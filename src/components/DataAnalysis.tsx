import React, { useMemo, useState, useEffect } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area, Cell 
} from 'recharts';
import { VirtualOrder, SimulationModel } from '../types';
import { parse, getHours } from 'date-fns';
import { calculateDeviceRevenueDist } from '../lib/simulator';
import { TrendingUp, Package, Smartphone, Clock, Calendar } from 'lucide-react';

interface DataAnalysisProps {
  data: VirtualOrder[];
  model?: SimulationModel | null;
}

const DataAnalysis: React.FC<DataAnalysisProps> = ({ data, model }) => {
  const [selectedDate, setSelectedDate] = useState<string>('');

  const configuredDeviceWeights = useMemo(() => {
    if (!model) return {} as Record<string, number>;
    return calculateDeviceRevenueDist(model);
  }, [model]);

  const stats = useMemo(() => {
    const itemCounts: Record<string, { count: number; amount: number }> = {};
    const deviceCounts: Record<string, { count: number; amount: number }> = {};
    const dailyDeviceStats: Record<string, Record<string, { count: number; amount: number }>> = {};
    const hourCounts: Record<number, number> = {};
    let totalAmount = 0;

    // Initialize hour counts
    for (let i = 0; i < 24; i++) hourCounts[i] = 0;

    data.forEach(order => {
      totalAmount += order.amount;

      if (!itemCounts[order.item_name]) {
        itemCounts[order.item_name] = { count: 0, amount: 0 };
      }
      itemCounts[order.item_name].count++;
      itemCounts[order.item_name].amount += order.amount;

      if (!deviceCounts[order.device_id]) {
        deviceCounts[order.device_id] = { count: 0, amount: 0 };
      }
      deviceCounts[order.device_id].count++;
      deviceCounts[order.device_id].amount += order.amount;

      const day = order.pay_time.slice(0, 10);
      if (!dailyDeviceStats[day]) dailyDeviceStats[day] = {};
      if (!dailyDeviceStats[day][order.device_id]) {
        dailyDeviceStats[day][order.device_id] = { count: 0, amount: 0 };
      }
      dailyDeviceStats[day][order.device_id].count++;
      dailyDeviceStats[day][order.device_id].amount += order.amount;

      // Time stats
      try {
        const date = parse(order.pay_time, 'yyyy-MM-dd HH:mm:ss', new Date());
        if (!isNaN(date.getTime())) {
          const hour = getHours(date);
          hourCounts[hour]++;
        }
      } catch (e) {
        // Ignore parsing errors for stats
      }
    });

    const totalOrders = data.length;

    const itemRanking = Object.entries(itemCounts)
      .map(([name, stats]) => ({ 
        name, 
        count: stats.count,
        amount: stats.amount,
        percentage: totalOrders > 0 ? (stats.count / totalOrders * 100).toFixed(1) : '0.0'
      }))
      .sort((a, b) => b.count - a.count);

    const deviceRanking = Object.entries(deviceCounts)
      .map(([name, deviceStats]) => {
        const actualPct = totalAmount > 0 ? deviceStats.amount / totalAmount * 100 : 0;
        const configPct = (configuredDeviceWeights[name] || 0) * 100;
        return { 
          name, 
          count: deviceStats.count,
          amount: deviceStats.amount,
          percentage: actualPct.toFixed(2),
          configWeight: configPct.toFixed(2),
          deviation: (actualPct - configPct).toFixed(2),
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const timeData = Object.entries(hourCounts).map(([hour, count]) => ({
      hour: `${hour.padStart(2, '0')}:00`,
      count
    }));

    const dailyRankings = Object.entries(dailyDeviceStats)
      .map(([date, devices]) => {
        const dayTotal = Object.values(devices).reduce((sum, d) => sum + d.amount, 0);
        const dayOrders = Object.values(devices).reduce((sum, d) => sum + d.count, 0);
        const ranking = Object.entries(devices)
          .map(([deviceId, deviceStats]) => {
            const actualPct = dayTotal > 0 ? deviceStats.amount / dayTotal * 100 : 0;
            const configPct = (configuredDeviceWeights[deviceId] || 0) * 100;
            return {
              deviceId,
              count: deviceStats.count,
              amount: deviceStats.amount,
              percentage: actualPct.toFixed(2),
              configWeight: configPct.toFixed(2),
              deviation: (actualPct - configPct).toFixed(2),
            };
          })
          .sort((a, b) => b.amount - a.amount);
        return { date, dayTotal, dayOrders, deviceCount: ranking.length, ranking };
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const maxDailyDeviceDeviation = dailyRankings.reduce((max, day) => {
      const dayMax = day.ranking.reduce(
        (dayPeak, device) => Math.max(dayPeak, Math.abs(parseFloat(device.deviation))),
        0
      );
      return Math.max(max, dayMax);
    }, 0);

    const maxDeviceDeviation = deviceRanking.reduce((max, device) => {
      return Math.max(max, Math.abs(parseFloat(device.deviation)));
    }, 0);

    return {
      itemRanking,
      deviceRanking,
      timeData,
      totalAmount,
      totalOrders,
      dailyRankings,
      maxDeviceDeviation,
      maxDailyDeviceDeviation,
    };
  }, [data, configuredDeviceWeights]);

  useEffect(() => {
    if (stats.dailyRankings.length === 0) {
      setSelectedDate('');
      return;
    }
    if (!selectedDate || !stats.dailyRankings.some(d => d.date === selectedDate)) {
      setSelectedDate(stats.dailyRankings[stats.dailyRankings.length - 1].date);
    }
  }, [data, stats.dailyRankings, selectedDate]);

  const activeDay = stats.dailyRankings.find(d => d.date === selectedDate) ?? null;

  if (data.length === 0) return null;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Data Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">总销售额</div>
          <div className="text-3xl font-bold text-slate-900">¥{stats.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">总订单量</div>
          <div className="text-3xl font-bold text-slate-900">{stats.totalOrders.toLocaleString()}</div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">平均客单价</div>
          <div className="text-3xl font-bold text-slate-900">¥{(stats.totalOrders > 0 ? stats.totalAmount / stats.totalOrders : 0).toFixed(2)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Item Ranking */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
              <Package size={20} />
            </div>
            <h3 className="font-semibold text-slate-800">
              商品销量排行
              <span className="ml-2 text-xs font-normal text-slate-400">共 {stats.itemRanking.length} 种</span>
            </h3>
          </div>
          <div className="flex-1 overflow-auto max-h-[600px] pr-2 custom-scrollbar">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-50">
                  <th className="text-left py-2">排名</th>
                  <th className="text-left py-2">商品名称</th>
                  <th className="text-right py-2">销量</th>
                  <th className="text-right py-2">占比</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {stats.itemRanking.map((item, index) => (
                  <tr key={item.name} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 font-mono text-slate-400">{index + 1}</td>
                    <td className="py-3 font-medium text-slate-700">{item.name}</td>
                    <td className="py-3 text-right font-bold text-indigo-600">{item.count}</td>
                    <td className="py-3 text-right">
                      <span className="inline-block px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-bold">
                        {item.percentage}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Device Ranking */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
              <Smartphone size={20} />
            </div>
            <h3 className="font-semibold text-slate-800">
              设备销量排行
              <span className="ml-2 text-xs font-normal text-slate-400">共 {stats.deviceRanking.length} 台</span>
              {model && (
                <span className="ml-2 text-xs font-normal text-amber-600">
                  最大偏差 {stats.maxDeviceDeviation.toFixed(2)}%
                </span>
              )}
            </h3>
          </div>
          <div className="flex-1 overflow-auto max-h-[600px] pr-2 custom-scrollbar">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-50">
                  <th className="text-left py-2">排名</th>
                  <th className="text-left py-2">设备 ID</th>
                  <th className="text-right py-2">销量</th>
                  <th className="text-right py-2">销售额</th>
                  <th className="text-right py-2">销售额占比</th>
                  {model && <th className="text-right py-2">配置权重</th>}
                  {model && <th className="text-right py-2">偏差</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {stats.deviceRanking.map((device, index) => (
                  <tr key={device.name} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 font-mono text-slate-400">{index + 1}</td>
                    <td className="py-3 font-medium text-slate-700 font-mono text-xs">{device.name}</td>
                    <td className="py-3 text-right font-bold text-emerald-600">{device.count}</td>
                    <td className="py-3 text-right text-slate-600">¥{device.amount.toFixed(0)}</td>
                    <td className="py-3 text-right">
                      <span className="inline-block px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-bold">
                        {device.percentage}%
                      </span>
                    </td>
                    {model && (
                      <td className="py-3 text-right">
                        <span className="inline-block px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full text-[10px] font-bold font-mono">
                          {device.configWeight}%
                        </span>
                      </td>
                    )}
                    {model && (
                      <td className="py-3 text-right">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                          Math.abs(parseFloat(device.deviation)) > 0.1
                            ? 'bg-red-50 text-red-600'
                            : 'bg-slate-50 text-slate-500'
                        }`}>
                          {parseFloat(device.deviation) > 0 ? '+' : ''}{device.deviation}%
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Daily Device Ranking */}
      {stats.dailyRankings.length > 0 && (
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-violet-50 rounded-lg text-violet-600">
                <Calendar size={20} />
              </div>
              <div>
                <h3 className="font-semibold text-slate-800">每日设备销售额排行</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  共 {stats.dailyRankings.length} 天
                  {model && ' · 配置权重为全局销售额占比目标'}
                  {model && (
                    <span className="text-amber-600">
                      {' '}· 单日最大偏差 {stats.maxDailyDeviceDeviation.toFixed(2)}%
                    </span>
                  )}
                </p>
              </div>
            </div>
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-violet-500 outline-none min-w-[180px]"
            >
              {stats.dailyRankings.map(day => (
                <option key={day.date} value={day.date}>
                  {day.date} · ¥{day.dayTotal.toFixed(0)} · {day.deviceCount} 台
                </option>
              ))}
            </select>
          </div>

          {activeDay && (
            <>
              <div className="grid grid-cols-3 gap-4 mb-4">
                <div className="bg-slate-50 rounded-xl p-3 text-center">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">当日销售额</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">¥{activeDay.dayTotal.toFixed(2)}</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 text-center">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">当日订单</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">{activeDay.dayOrders}</div>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 text-center">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">活跃设备</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">{activeDay.deviceCount} 台</div>
                </div>
              </div>
              <div className="overflow-auto max-h-[600px] pr-2 custom-scrollbar">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white z-10">
                    <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-50">
                      <th className="text-left py-2">排名</th>
                      <th className="text-left py-2">设备编号</th>
                      <th className="text-right py-2">销量</th>
                      <th className="text-right py-2">销售额</th>
                      <th className="text-right py-2">当日销售额占比</th>
                      {model && <th className="text-right py-2">配置权重</th>}
                      {model && <th className="text-right py-2">偏差</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {activeDay.ranking.map((device, index) => (
                      <tr key={device.deviceId} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 font-mono text-slate-400">{index + 1}</td>
                        <td className="py-3 font-medium text-slate-700 font-mono text-xs">{device.deviceId}</td>
                        <td className="py-3 text-right font-bold text-violet-600">{device.count}</td>
                        <td className="py-3 text-right text-slate-600">¥{device.amount.toFixed(2)}</td>
                        <td className="py-3 text-right">
                          <span className="inline-block px-2 py-0.5 bg-violet-50 text-violet-600 rounded-full text-[10px] font-bold">
                            {device.percentage}%
                          </span>
                        </td>
                        {model && (
                          <td className="py-3 text-right">
                            <span className="inline-block px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full text-[10px] font-bold font-mono">
                              {device.configWeight}%
                            </span>
                          </td>
                        )}
                        {model && (
                          <td className="py-3 text-right">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                              Math.abs(parseFloat(device.deviation)) > 0.1
                                ? 'bg-red-50 text-red-600'
                                : 'bg-slate-50 text-slate-500'
                            }`}>
                              {parseFloat(device.deviation) > 0 ? '+' : ''}{device.deviation}%
                            </span>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Time Distribution */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center gap-2 mb-6">
          <div className="p-2 bg-amber-50 rounded-lg text-amber-600">
            <Clock size={20} />
          </div>
          <h3 className="font-semibold text-slate-800">24小时销售趋势</h3>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats.timeData}>
              <defs>
                <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="hour" 
                tick={{ fontSize: 11, fill: '#64748b' }}
                interval={2}
              />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
              />
              <Area 
                type="monotone" 
                dataKey="count" 
                stroke="#f59e0b" 
                strokeWidth={3}
                fillOpacity={1} 
                fill="url(#colorCount)" 
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default DataAnalysis;
