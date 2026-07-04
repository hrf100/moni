import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, PieChart, Pie, Cell, Legend, AreaChart, Area, ComposedChart
} from 'recharts';
import { 
  Upload, FileSpreadsheet, TrendingUp, Package, Smartphone, Clock, 
  DollarSign, ShoppingCart, Calendar, BarChart3, PieChart as PieChartIcon,
  Activity, ArrowUpRight, ArrowDownRight, Minus, MapPin
} from 'lucide-react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { parse, getHours, getDay, format, differenceInDays, eachDayOfInterval, startOfDay } from 'date-fns';
import { cn } from '../lib/utils';
import { RealOrder } from '../types';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'];

interface StatisticalAnalysisProps {
  onDataLoad?: (data: RealOrder[]) => void;
  initialData?: RealOrder[];
}

interface AnalysisData {
  totalOrders: number;
  totalAmount: number;
  avgOrderAmount: number;
  maxOrderAmount: number;
  minOrderAmount: number;
  uniqueItems: number;
  uniqueDevices: number;
  dateRange: { start: string; end: string } | null;
  itemRanking: Array<{ name: string; count: number; amount: number; percentage: string }>;
  deviceRanking: Array<{ deviceId: string; address: string; count: number; amount: number; percentage: string }>;
  hourlyDistribution: Array<{ hour: string; count: number; amount: number }>;
  dailyTrend: Array<{ date: string; count: number; amount: number }>;
  weeklyDistribution: Array<{ day: string; count: number; amount: number }>;
  amountDistribution: Array<{ range: string; count: number }>;
  topItemsByHour: Array<{ hour: string; topItem: string; count: number }>;
  devicePerformance: Array<{ deviceId: string; address: string; label: string; items: number; amount: number; avgAmount: number }>;
  districtRanking: Array<{ name: string; count: number; amount: number; percentage: string }>;
  districtDistribution: Array<{ district: string; count: number; amount: number }>;
}

const StatisticalAnalysis: React.FC<StatisticalAnalysisProps> = ({ onDataLoad, initialData = [] }) => {
  const [data, setData] = useState<RealOrder[]>(initialData);
  const [fileName, setFileName] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsReady(true);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  // 当 initialData 变化时更新本地状态
  useEffect(() => {
    if (initialData && initialData.length > 0) {
      setData(initialData);
    }
  }, [initialData]);

  const processFile = (file: File) => {
    setFileName(file.name);
    setIsLoading(true);

    const fileName = file.name.toLowerCase();

    if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      // Excel 文件：先转换为 CSV，再用 PapaParse 解析
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const binaryStr = evt.target?.result;
          const workbook = XLSX.read(binaryStr, { type: 'binary' });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          
          // 将 Excel 转换为 CSV 字符串
          const csvStr = XLSX.utils.sheet_to_csv(sheet);
          
          // 使用 PapaParse 解析 CSV
          Papa.parse(csvStr, {
            header: true,
            skipEmptyLines: true,
            transformHeader: (header) => {
              return header.replace(/^\uFEFF/, '').trim();
            },
            complete: (results) => {
              const parsedData = results.data as RealOrder[];
              setData(parsedData);
              onDataLoad?.(parsedData);
              setIsLoading(false);
            },
            error: (err) => {
              console.error('Error parsing Excel file:', err);
              setIsLoading(false);
            }
          });
        } catch (err) {
          console.error('Error parsing Excel file:', err);
          setIsLoading(false);
        }
      };
      reader.readAsBinaryString(file);
    } else {
      // CSV 文件：直接使用 PapaParse 解析
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header) => {
          return header.replace(/^\uFEFF/, '').trim();
        },
        complete: (results) => {
          const parsedData = results.data as RealOrder[];
          setData(parsedData);
          onDataLoad?.(parsedData);
          setIsLoading(false);
        },
        error: (err) => {
          console.error('Error parsing CSV file:', err);
          setIsLoading(false);
        }
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      const fileName = file.name.toLowerCase();
      if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls') || fileName.endsWith('.csv')) {
        processFile(file);
      }
    }
  };

  const analysis: AnalysisData = useMemo(() => {
    if (data.length === 0) {
      return {
        totalOrders: 0,
        totalAmount: 0,
        avgOrderAmount: 0,
        maxOrderAmount: 0,
        minOrderAmount: 0,
        uniqueItems: 0,
        uniqueDevices: 0,
        dateRange: null,
        itemRanking: [],
        deviceRanking: [],
        hourlyDistribution: [],
        dailyTrend: [],
        weeklyDistribution: [],
        amountDistribution: [],
        topItemsByHour: [],
        devicePerformance: [],
        districtRanking: [],
        districtDistribution: []
      };
    }

    const itemCounts: Record<string, { count: number; amount: number }> = {};
    const deviceCounts: Record<string, { count: number; amount: number }> = {};
    const deviceAddressMap: Record<string, string> = {};
    const districtCounts: Record<string, { count: number; amount: number }> = {};
    const hourCounts: Record<number, { count: number; amount: number }> = {};
    const dayCounts: Record<number, { count: number; amount: number }> = {};
    const dateCounts: Record<string, { count: number; amount: number }> = {};
    const amountRanges: Record<string, number> = {
      '0-5': 0, '5-10': 0, '10-20': 0, '20-50': 0, '50-100': 0, '100+': 0
    };
    const itemByHour: Record<number, Record<string, number>> = {};
    const deviceItemStats: Record<string, { items: Set<string>; amount: number; count: number }> = {};

    let totalAmount = 0;
    let maxAmount = 0;
    let minAmount = Infinity;
    const dates: Date[] = [];

    for (let i = 0; i < 24; i++) {
      hourCounts[i] = { count: 0, amount: 0 };
      itemByHour[i] = {};
    }
    for (let i = 0; i < 7; i++) {
      dayCounts[i] = { count: 0, amount: 0 };
    }

    data.forEach((rawOrder: any) => {
      // 字段名映射 - 支持中文和英文字段名
      const order: any = {};
      Object.keys(rawOrder).forEach(key => {
        const normalizedKey = key.trim();
        order[normalizedKey] = rawOrder[key];
      });

      // 提取字段值（支持多种字段名）
      const payTime = order['订单创建时间'] || order['pay_time'] || order['paytime'] || order['支付时间'] || order['下单时间'] || order['交易时间'] || order['时间'] || order['日期'] || order['订单时间'] || order['创建时间'] || order['付款时间'] || order.date || order.time || order.datetime || order.created_at || order.timestamp;
      const itemName = order['商品名称'] || order['item_name'] || order['itemname'] || order['商品'] || order.item || order.product || order['产品名称'] || '未知商品';
      const deviceId = order['设备编号'] || order['设备id'] || order['机器编号'] || order.device_id || order.deviceid || order.device || '未知设备';
      const deviceAddress = order['设备实际地址'] || order['设备地址'] || order['设备详细地址'] || order['地址'] || order.address || order['详细地址'] || order['位置'] || order.location || '';
      const district = order['区'] || order['区域'] || order['行政区'] || order.district || '';
      const amount = Number(order['支付金额'] || order['销售价格'] || order['金额'] || order['交易价格'] || order['价格'] || order.amount || order.price || order.total || order['总金额'] || order.money) || 0;

      if (!payTime) return;

      totalAmount += amount;
      maxAmount = Math.max(maxAmount, amount);
      minAmount = Math.min(minAmount, amount);

      const itemNameStr = String(itemName);
      const deviceIdStr = String(deviceId);

      if (!itemCounts[itemNameStr]) {
        itemCounts[itemNameStr] = { count: 0, amount: 0 };
      }
      itemCounts[itemNameStr].count++;
      itemCounts[itemNameStr].amount += amount;

      if (!deviceCounts[deviceIdStr]) {
        deviceCounts[deviceIdStr] = { count: 0, amount: 0 };
      }
      deviceCounts[deviceIdStr].count++;
      deviceCounts[deviceIdStr].amount += amount;

      // 保存设备地址信息（不含设备名称）
      if (!deviceAddressMap[deviceIdStr] && deviceAddress) {
        deviceAddressMap[deviceIdStr] = String(deviceAddress).trim();
      }

      // 统计区销售数据
      const districtStr = String(district || '未知区域').trim();
      if (districtStr) {
        if (!districtCounts[districtStr]) {
          districtCounts[districtStr] = { count: 0, amount: 0 };
        }
        districtCounts[districtStr].count++;
        districtCounts[districtStr].amount += amount;
      }

      if (!deviceItemStats[deviceIdStr]) {
        deviceItemStats[deviceIdStr] = { items: new Set(), amount: 0, count: 0 };
      }
      deviceItemStats[deviceIdStr].items.add(itemNameStr);
      deviceItemStats[deviceIdStr].amount += amount;
      deviceItemStats[deviceIdStr].count++;

      if (amount <= 5) amountRanges['0-5']++;
      else if (amount <= 10) amountRanges['5-10']++;
      else if (amount <= 20) amountRanges['10-20']++;
      else if (amount <= 50) amountRanges['20-50']++;
      else if (amount <= 100) amountRanges['50-100']++;
      else amountRanges['100+']++;

      try {
        let date: Date | null = null;
        const payTimeStr = String(payTime).trim();
        
        // 尝试多种日期格式
        const dateFormats = [
          'yyyy-MM-dd HH:mm:ss', 'yyyy/MM/dd HH:mm:ss', 'yyyy-MM-dd HH:mm',
          'yyyy/MM/dd HH:mm', 'MM/dd/yyyy HH:mm:ss', 'dd/MM/yyyy HH:mm:ss',
          'yyyy-MM-dd', 'yyyy/MM/dd'
        ];
        
        for (const fmt of dateFormats) {
          const parsed = parse(payTimeStr, fmt, new Date());
          if (!isNaN(parsed.getTime())) {
            date = parsed;
            break;
          }
        }
        
        // 如果 date-fns 解析失败，尝试原生 Date 解析
        if (!date || isNaN(date.getTime())) {
          // 处理 Excel 序列号日期 (如 45000 表示 2023-03-15)
          if (/^\d+(\.\d+)?$/.test(payTimeStr)) {
            const excelDate = Number(payTimeStr);
            // Excel 日期从 1899-12-30 开始计算
            date = new Date((excelDate - 25569) * 86400 * 1000);
          } else {
            date = new Date(payTimeStr);
          }
        }

        if (date && !isNaN(date.getTime())) {
          dates.push(date);
          const hour = getHours(date);
          const day = getDay(date);
          const dateStr = format(date, 'yyyy-MM-dd');

          hourCounts[hour].count++;
          hourCounts[hour].amount += amount;

          dayCounts[day].count++;
          dayCounts[day].amount += amount;

          if (!dateCounts[dateStr]) {
            dateCounts[dateStr] = { count: 0, amount: 0 };
          }
          dateCounts[dateStr].count++;
          dateCounts[dateStr].amount += amount;

          if (!itemByHour[hour][itemNameStr]) {
            itemByHour[hour][itemNameStr] = 0;
          }
          itemByHour[hour][itemNameStr]++;
        }
      } catch (e) {
        // Ignore parsing errors
      }
    });

    const totalOrders = data.length;
    const itemRanking = Object.entries(itemCounts)
      .map(([name, stats]) => ({
        name,
        count: stats.count,
        amount: stats.amount,
        percentage: ((stats.count / totalOrders) * 100).toFixed(1)
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    const deviceRanking = Object.entries(deviceCounts)
      .map(([deviceId, stats]) => ({
        deviceId,
        address: deviceAddressMap[deviceId] || '',
        count: stats.count,
        amount: stats.amount,
        percentage: ((stats.count / totalOrders) * 100).toFixed(1)
      }))
      .sort((a, b) => b.amount - a.amount);

    const hourlyDistribution = Object.entries(hourCounts)
      .map(([hour, stats]) => ({
        hour: `${hour.padStart(2, '0')}:00`,
        count: stats.count,
        amount: stats.amount
      }))
      .sort((a, b) => parseInt(a.hour) - parseInt(b.hour));

    const dayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const weeklyDistribution = Object.entries(dayCounts)
      .map(([day, stats]) => ({
        day: dayNames[parseInt(day)],
        count: stats.count,
        amount: stats.amount
      }));

    const dailyTrend = Object.entries(dateCounts)
      .map(([date, stats]) => ({
        date,
        count: stats.count,
        amount: stats.amount
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const amountDistribution = Object.entries(amountRanges).map(([range, count]) => ({
      range: `¥${range}`,
      count
    }));

    const topItemsByHour = Object.entries(itemByHour).map(([hour, items]) => {
      const sorted = Object.entries(items).sort((a, b) => b[1] - a[1]);
      return {
        hour: `${hour.padStart(2, '0')}:00`,
        topItem: sorted[0]?.[0] || '无',
        count: sorted[0]?.[1] || 0
      };
    }).sort((a, b) => parseInt(a.hour) - parseInt(b.hour));

    const devicePerformance = Object.entries(deviceItemStats)
      .map(([deviceId, stats]) => {
        const address = deviceAddressMap[deviceId] || '';
        return {
          deviceId,
          address,
          label: address ? `${deviceId} · ${address}` : deviceId,
          items: stats.items.size,
          amount: stats.amount,
          avgAmount: stats.count > 0 ? stats.amount / stats.count : 0
        };
      })
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 15);

    // 区销售排行
    const districtRanking = Object.entries(districtCounts)
      .map(([name, stats]) => ({
        name,
        count: stats.count,
        amount: stats.amount,
        percentage: ((stats.count / totalOrders) * 100).toFixed(1)
      }))
      .sort((a, b) => b.amount - a.amount);

    // 区销售分布（用于图表）
    const districtDistribution = Object.entries(districtCounts)
      .map(([district, stats]) => ({
        district,
        count: stats.count,
        amount: stats.amount
      }))
      .sort((a, b) => b.amount - a.amount);

    dates.sort((a, b) => a.getTime() - b.getTime());
    const dateRange = dates.length > 0 ? {
      start: format(dates[0], 'yyyy-MM-dd'),
      end: format(dates[dates.length - 1], 'yyyy-MM-dd')
    } : null;

    return {
      totalOrders,
      totalAmount,
      avgOrderAmount: totalOrders > 0 ? totalAmount / totalOrders : 0,
      maxOrderAmount: maxAmount,
      minOrderAmount: minAmount === Infinity ? 0 : minAmount,
      uniqueItems: Object.keys(itemCounts).length,
      uniqueDevices: Object.keys(deviceCounts).length,
      dateRange,
      itemRanking,
      deviceRanking,
      hourlyDistribution,
      dailyTrend,
      weeklyDistribution,
      amountDistribution,
      topItemsByHour,
      devicePerformance,
      districtRanking,
      districtDistribution
    };
  }, [data]);

  if (data.length === 0) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-purple-50 rounded-lg text-purple-600">
                <BarChart3 size={20} />
              </div>
              <h2 className="font-semibold text-slate-800">统计分析</h2>
            </div>
          </div>
          <div className="p-8">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={cn(
                "relative group cursor-pointer block border-2 border-dashed rounded-xl p-12 transition-all",
                isDragging 
                  ? "border-purple-500 bg-purple-50/50" 
                  : "border-slate-200 hover:border-purple-400 hover:bg-purple-50/30"
              )}
            >
              <label className="block w-full h-full cursor-pointer">
                <input 
                  type="file" 
                  accept=".xlsx,.xls,.csv" 
                  onChange={handleFileUpload} 
                  className="hidden" 
                  disabled={isLoading}
                />
                <div className="flex flex-col items-center text-center">
                  <div className={cn(
                    "w-16 h-16 rounded-full flex items-center justify-center mb-4 transition-colors",
                    isDragging
                      ? "bg-purple-100 text-purple-600"
                      : "bg-slate-100 text-slate-400 group-hover:bg-purple-100 group-hover:text-purple-600"
                  )}>
                    {isLoading ? (
                      <Activity className="w-8 h-8 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-8 h-8" />
                    )}
                  </div>
                  <span className="text-lg font-medium text-slate-700">
                    {isLoading ? '正在解析...' : isDragging ? '松开以上传文件' : '上传或拖拽 Excel/CSV 文件进行统计分析'}
                  </span>
                  <span className="text-sm text-slate-400 mt-2">
                    支持 .xlsx, .xls, .csv 格式
                  </span>
                </div>
              </label>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-50 rounded-lg text-purple-600">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <span className="text-sm font-medium text-slate-700">{fileName}</span>
              <span className="text-xs text-slate-400 ml-2">已加载 {data.length} 条记录</span>
            </div>
          </div>
          <label className="cursor-pointer">
            <input 
              type="file" 
              accept=".xlsx,.xls,.csv" 
              onChange={handleFileUpload} 
              className="hidden" 
            />
            <span className="text-sm text-purple-600 hover:text-purple-700 font-medium">
              更换文件
            </span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <ShoppingCart className="w-4 h-4 text-blue-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">总订单</span>
          </div>
          <div className="text-2xl font-bold text-slate-900">{analysis.totalOrders.toLocaleString()}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <DollarSign className="w-4 h-4 text-emerald-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">总销售额</span>
          </div>
          <div className="text-2xl font-bold text-slate-900">¥{analysis.totalAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-amber-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">平均客单</span>
          </div>
          <div className="text-2xl font-bold text-slate-900">¥{analysis.avgOrderAmount.toFixed(2)}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Package className="w-4 h-4 text-purple-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">商品种类</span>
          </div>
          <div className="text-2xl font-bold text-slate-900">{analysis.uniqueItems}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Smartphone className="w-4 h-4 text-cyan-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">设备数量</span>
          </div>
          <div className="text-2xl font-bold text-slate-900">{analysis.uniqueDevices}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Calendar className="w-4 h-4 text-rose-500" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">数据周期</span>
          </div>
          {analysis.dateRange ? (
            <>
              <div className="text-sm font-bold text-slate-900 leading-snug">
                {analysis.dateRange.start}
                <span className="text-slate-400 font-normal mx-1">~</span>
                {analysis.dateRange.end}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                共 {differenceInDays(new Date(analysis.dateRange.end), new Date(analysis.dateRange.start)) + 1} 天
              </div>
            </>
          ) : (
            <div className="text-lg font-bold text-slate-900">-</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
              <Clock size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">24小时销售分布</h3>
          </div>
          <div className="h-72 w-full min-w-0">
            {isReady && analysis.hourlyDistribution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={analysis.hourlyDistribution}>
                  <defs>
                    <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={2} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10 }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                    formatter={(value: number, name: string) => [
                      name === 'amount' ? `¥${value.toFixed(2)}` : value,
                      name === 'amount' ? '销售额' : '订单数'
                    ]}
                  />
                  <Bar yAxisId="left" dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} name="count" />
                  <Line yAxisId="right" type="monotone" dataKey="amount" stroke="#10b981" strokeWidth={2} dot={false} name="amount" />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">暂无数据</div>
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
              <Calendar size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">每周销售分布</h3>
          </div>
          <div className="h-72 w-full min-w-0">
            {isReady && analysis.weeklyDistribution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.weeklyDistribution}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                  />
                  <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} name="订单数" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">暂无数据</div>
            )}
          </div>
        </div>
      </div>

      {analysis.dailyTrend.length > 1 && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-amber-50 rounded-lg text-amber-600">
              <TrendingUp size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">每日销售趋势</h3>
          </div>
          <div className="h-72 w-full min-w-0">
            {isReady && analysis.dailyTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analysis.dailyTrend}>
                  <defs>
                    <linearGradient id="colorDailyAmount" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#f59e0b" strokeWidth={2} fill="url(#colorDailyAmount)" name="销售额" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">暂无数据</div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-purple-50 rounded-lg text-purple-600">
              <Package size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">商品销售排行 Top 20</h3>
          </div>
          <div className="overflow-auto max-h-[400px]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-100">
                  <th className="text-left py-2">#</th>
                  <th className="text-left py-2">商品</th>
                  <th className="text-right py-2">销量</th>
                  <th className="text-right py-2">销售额</th>
                  <th className="text-right py-2">占比</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {analysis.itemRanking.map((item, index) => (
                  <tr key={item.name} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-2.5 text-slate-400 font-mono text-xs">{index + 1}</td>
                    <td className="py-2.5 font-medium text-slate-700 truncate max-w-[120px]">{item.name}</td>
                    <td className="py-2.5 text-right font-bold text-purple-600">{item.count}</td>
                    <td className="py-2.5 text-right text-slate-600">¥{item.amount.toFixed(0)}</td>
                    <td className="py-2.5 text-right">
                      <span className="inline-block px-2 py-0.5 bg-purple-50 text-purple-600 rounded-full text-[10px] font-bold">
                        {item.percentage}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-cyan-50 rounded-lg text-cyan-600">
              <Smartphone size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">
              设备销售排行
              <span className="ml-2 text-xs font-normal text-slate-400">共 {analysis.deviceRanking.length} 台</span>
            </h3>
          </div>
          <div className="overflow-auto max-h-[600px]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-100">
                  <th className="text-left py-2">#</th>
                  <th className="text-left py-2">设备编号</th>
                  <th className="text-left py-2">地址</th>
                  <th className="text-right py-2">销量</th>
                  <th className="text-right py-2">销售额</th>
                  <th className="text-right py-2">占比</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {analysis.deviceRanking.map((device, index) => (
                  <tr key={device.deviceId} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-2.5 text-slate-400 font-mono text-xs">{index + 1}</td>
                    <td className="py-2.5 font-mono font-medium text-slate-700 text-xs">{device.deviceId}</td>
                    <td className="py-2.5 text-slate-600 text-xs truncate max-w-[180px]" title={device.address}>
                      {device.address || '-'}
                    </td>
                    <td className="py-2.5 text-right font-bold text-cyan-600">{device.count}</td>
                    <td className="py-2.5 text-right text-slate-600">¥{device.amount.toFixed(0)}</td>
                    <td className="py-2.5 text-right">
                      <span className="inline-block px-2 py-0.5 bg-cyan-50 text-cyan-600 rounded-full text-[10px] font-bold">
                        {device.percentage}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-orange-50 rounded-lg text-orange-600">
              <MapPin size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">区域销售排行</h3>
          </div>
          <div className="overflow-auto max-h-[400px]">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-100">
                  <th className="text-left py-2">#</th>
                  <th className="text-left py-2">区域</th>
                  <th className="text-right py-2">销量</th>
                  <th className="text-right py-2">销售额</th>
                  <th className="text-right py-2">占比</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {analysis.districtRanking.map((district, index) => (
                  <tr key={district.name} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-2.5 text-slate-400 font-mono text-xs">{index + 1}</td>
                    <td className="py-2.5 font-medium text-slate-700">{district.name}</td>
                    <td className="py-2.5 text-right font-bold text-orange-600">{district.count}</td>
                    <td className="py-2.5 text-right text-slate-600">¥{district.amount.toFixed(0)}</td>
                    <td className="py-2.5 text-right">
                      <span className="inline-block px-2 py-0.5 bg-orange-50 text-orange-600 rounded-full text-[10px] font-bold">
                        {district.percentage}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-rose-50 rounded-lg text-rose-600">
              <PieChartIcon size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">订单金额分布</h3>
          </div>
          <div className="h-64 w-full min-w-0">
            {isReady && analysis.amountDistribution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analysis.amountDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="count"
                    nameKey="range"
                    label={({ range, percent }) => `${range} (${(percent * 100).toFixed(0)}%)`}
                    labelLine={false}
                  >
                    {analysis.amountDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">暂无数据</div>
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
              <Activity size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">设备绩效分析</h3>
          </div>
          <div className="h-64 w-full min-w-0">
            {isReady && analysis.devicePerformance.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.devicePerformance} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis dataKey="deviceId" type="category" tick={{ fontSize: 10 }} width={100} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                    labelFormatter={(_, payload) => {
                      const item = payload?.[0]?.payload;
                      if (!item) return '';
                      return item.address ? `${item.deviceId} · ${item.address}` : item.deviceId;
                    }}
                    formatter={(value: number, name: string) => [
                      name === 'amount' ? `¥${value.toFixed(2)}` : value,
                      name === 'amount' ? '销售额' : name === 'items' ? '商品种类' : '平均客单'
                    ]}
                  />
                  <Bar dataKey="amount" fill="#6366f1" radius={[0, 4, 4, 0]} name="amount" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">暂无数据</div>
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 bg-orange-50 rounded-lg text-orange-600">
              <MapPin size={18} />
            </div>
            <h3 className="font-semibold text-slate-800">区域销售分布</h3>
          </div>
          <div className="h-64 w-full min-w-0">
            {isReady && analysis.districtDistribution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.districtDistribution} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis dataKey="district" type="category" tick={{ fontSize: 10 }} width={60} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                    formatter={(value: number, name: string) => [
                      name === 'amount' ? `¥${value.toFixed(2)}` : value,
                      name === 'amount' ? '销售额' : '订单数'
                    ]}
                  />
                  <Bar dataKey="amount" fill="#f97316" radius={[0, 4, 4, 0]} name="amount" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">暂无数据</div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 mb-6">
          <div className="p-2 bg-orange-50 rounded-lg text-orange-600">
            <Clock size={18} />
          </div>
          <h3 className="font-semibold text-slate-800">各时段热销商品</h3>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12 gap-2">
          {analysis.topItemsByHour.map((item) => (
            <div key={item.hour} className="bg-slate-50 rounded-xl p-3 text-center">
              <div className="text-[10px] font-bold text-slate-400 mb-1">{item.hour}</div>
              <div className="text-xs font-medium text-slate-700 truncate" title={item.topItem}>
                {item.topItem}
              </div>
              <div className="text-[10px] text-orange-600 font-bold mt-1">{item.count}单</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default StatisticalAnalysis;
