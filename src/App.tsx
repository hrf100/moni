import React, { useState, useMemo } from 'react';
import { 
  Upload, 
  Play, 
  Download, 
  BarChart3, 
  Settings2, 
  FileJson, 
  CheckCircle2, 
  AlertCircle,
  Database,
  RefreshCw,
  Clock,
  Package,
  Monitor,
  PieChart as PieChartIcon,
  Sparkles
} from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';

import { RealOrder, SimulationModel, SimulationParams, VirtualOrder } from './types';
import { learnFromData, generateVirtualData, exportToCsv } from './lib/simulator';
import { cn } from './lib/utils';
import DataAnalysis from './components/DataAnalysis';
import ModelTuner from './components/ModelTuner';
import StatisticalAnalysis from './components/StatisticalAnalysis';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

export default function App() {
  const [mainTab, setMainTab] = useState<'simulator' | 'statistics'>('statistics');
  const [realData, setRealData] = useState<RealOrder[] | null>(null);
  const [model, setModel] = useState<SimulationModel | null>(null);
  /** 上传/重新学习模型时递增，用于 ModelTuner 重置权重 UI（应用调整时不递增） */
  const [weightsSeed, setWeightsSeed] = useState(0);
  const [virtualData, setVirtualData] = useState<VirtualOrder[] | null>(null);
  const [resultsTab, setResultsTab] = useState<'preview' | 'analysis'>('preview');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  
  // 统计分析页面数据状态
  const [statisticsData, setStatisticsData] = useState<RealOrder[]>([]);

  const [params, setParams] = useState<SimulationParams>({
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(new Date(Date.now() + 7 * 86400000), 'yyyy-MM-dd'),
    totalOrders: 1000,
    dailyDeviceRevenueMax: 0,
    dailyDeviceWeightMaxDeviation: 0.4,
  });

  const processFile = (file: File) => {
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
              const data = results.data as RealOrder[];
              if (data.length === 0) {
                setError('Excel 文件为空或格式无效。');
                return;
              }
              processData(data);
            },
            error: (err) => {
              setError(`解析 Excel 出错: ${err.message}`);
            }
          });
        } catch (err) {
          setError(`解析 Excel 出错: ${err instanceof Error ? err.message : '未知错误'}`);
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
          const data = results.data as RealOrder[];
          if (data.length === 0) {
            setError('CSV 文件为空或格式无效。');
            return;
          }
          processData(data);
        },
        error: (err) => {
          setError(`解析 CSV 出错: ${err.message}`);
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
      } else {
        setError('请上传 .xlsx, .xls 或 .csv 格式的文件');
      }
    }
  };

  const applyLearnedModel = (learnedModel: SimulationModel) => {
    setModel(learnedModel);
    setWeightsSeed((s) => s + 1);
    setError(null);
  };

  const processData = (data: RealOrder[]) => {
    try {
      setRealData(data);
      applyLearnedModel(learnFromData(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : '分析数据失败。');
      setRealData(null);
      setModel(null);
    }
  };

  const loadExampleData = () => {
    const exampleData: RealOrder[] = [
      { order_id: '1', pay_time: '2024-01-01 08:30:00', item_name: '可口可乐', device_id: 'VM-001', amount: 3.5 },
      { order_id: '2', pay_time: '2024-01-01 09:15:00', item_name: '农夫山泉', device_id: 'VM-001', amount: 2.0 },
      { order_id: '3', pay_time: '2024-01-01 12:45:00', item_name: '三明治', device_id: 'VM-002', amount: 12.0 },
      { order_id: '4', pay_time: '2024-01-01 13:10:00', item_name: '可口可乐', device_id: 'VM-002', amount: 3.5 },
      { order_id: '5', pay_time: '2024-01-01 18:20:00', item_name: '薯片', device_id: 'VM-001', amount: 5.0 },
      { order_id: '6', pay_time: '2024-01-01 19:05:00', item_name: '农夫山泉', device_id: 'VM-003', amount: 2.0 },
      { order_id: '7', pay_time: '2024-01-01 21:30:00', item_name: '啤酒', device_id: 'VM-003', amount: 8.0 },
    ];
    // Generate more random-ish data for a better model
    const items = ['可口可乐', '农夫山泉', '三明治', '薯片', '啤酒', '咖啡', '绿茶'];
    const devices = ['VM-001', 'VM-002', 'VM-003', 'VM-004'];
    for (let i = 0; i < 100; i++) {
      const hour = Math.floor(Math.random() * 24);
      const minute = Math.floor(Math.random() * 60);
      const item = items[Math.floor(Math.random() * items.length)];
      const device = devices[Math.floor(Math.random() * devices.length)];
      exampleData.push({
        order_id: `E-${i}`,
        pay_time: `2024-01-01 ${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}:00`,
        item_name: item,
        device_id: device,
        amount: Number((Math.random() * 15 + 2).toFixed(1))
      });
    }
    processData(exampleData);
  };

  const handleGenerate = () => {
    if (!model) return;
    setIsGenerating(true);
    setError(null);

    // Simulate a small delay for "processing" feel
    setTimeout(() => {
      try {
        const generated = generateVirtualData(model, params);
        setVirtualData(generated);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate data. Check your parameters.');
      } finally {
        setIsGenerating(false);
      }
    }, 800);
  };

  const handleDownload = () => {
    if (!virtualData) return;
    const csv = exportToCsv(virtualData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `virtual_orders_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hourChartData = useMemo(() => {
    if (!model) return [];
    return Object.entries(model.hourDist).map(([hour, prob]) => ({
      hour: `${hour}:00`,
      probability: Number((Number(prob) * 100).toFixed(2))
    }));
  }, [model]);

  const topItemsData = useMemo(() => {
    if (!model) return [];
    // Aggregate item popularity across all hours
    const itemPopularity: Record<string, number> = {};
    Object.values(model.itemDistByHour).forEach(hourDist => {
      Object.entries(hourDist).forEach(([item, prob]) => {
        itemPopularity[item] = (itemPopularity[item] || 0) + Number(prob);
      });
    });
    
    return Object.entries(itemPopularity)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, value]) => ({ name, value }));
  }, [model]);

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-slate-900 font-sans selection:bg-blue-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg">
              <RefreshCw className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">统计分析</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded uppercase tracking-wider">v1.0.0</span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        {/* Main Tab Navigation */}
        <div className="flex bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm">
          <button
            onClick={() => setMainTab('statistics')}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-3 px-6 rounded-xl text-sm font-bold transition-all",
              mainTab === 'statistics' 
                ? "bg-purple-600 text-white shadow-lg shadow-purple-200" 
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-50"
            )}
          >
            <PieChartIcon className="w-4 h-4" />
            统计分析
          </button>
          <button
            onClick={() => setMainTab('simulator')}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-3 px-6 rounded-xl text-sm font-bold transition-all",
              mainTab === 'simulator' 
                ? "bg-blue-600 text-white shadow-lg shadow-blue-200" 
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-50"
            )}
          >
            <Sparkles className="w-4 h-4" />
            数据模拟
          </button>
        </div>

        {mainTab === 'statistics' ? (
          <StatisticalAnalysis 
            initialData={statisticsData}
            onDataLoad={(data) => {
              setStatisticsData(data);
              try {
                setRealData(data);
                applyLearnedModel(learnFromData(data));
              } catch (err) {
                setError(err instanceof Error ? err.message : '分析数据失败。');
                setRealData(null);
                setModel(null);
              }
            }} 
          />
        ) : (
          <>
        {/* Error Alert */}
        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center gap-3"
            >
              <AlertCircle className="w-5 h-5" />
              <p className="text-sm font-medium">{error}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Controls */}
          <div className="lg:col-span-4 space-y-8">
            {/* Phase 1: Upload & Learn */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 font-bold text-sm">1</div>
                  <h2 className="font-semibold">数据学习</h2>
                </div>
                {model && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
              </div>
              <div className="p-6">
                <p className="text-sm text-slate-500 mb-6">上传真实的自动售货机销售数据 (CSV/Excel) 以训练概率模型。</p>
                
                <div
                  className={cn(
                    "relative group cursor-pointer block border-2 border-dashed rounded-xl p-8 transition-all",
                    isDragging ? "border-blue-500 bg-blue-50 scale-[1.02]" :
                    realData ? "border-emerald-200 bg-emerald-50/30" : "border-slate-200 hover:border-blue-400 hover:bg-blue-50/30"
                  )}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <input 
                    type="file" 
                    accept=".csv,.xlsx,.xls" 
                    onChange={handleFileUpload} 
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <div className="flex flex-col items-center text-center">
                    <div className={cn(
                      "w-12 h-12 rounded-full flex items-center justify-center mb-4 transition-colors",
                      isDragging ? "bg-blue-100 text-blue-600" :
                      realData ? "bg-emerald-100 text-emerald-600" : "bg-slate-100 text-slate-400 group-hover:bg-blue-100 group-hover:text-blue-600"
                    )}>
                      <Upload className={cn("w-6 h-6", isDragging && "animate-bounce")} />
                    </div>
                    <span className="text-sm font-medium text-slate-700">
                      {isDragging ? "松开以上传文件" : realData ? "数据加载成功" : "拖放文件或点击上传"}
                    </span>
                    <span className="text-xs text-slate-400 mt-1">
                      {realData ? `已分析 ${realData.length} 条记录` : "支持 CSV、Excel 格式"}
                    </span>
                  </div>
                </div>

                {!realData && (
                  <button 
                    onClick={loadExampleData}
                    className="w-full mt-4 py-2 border border-blue-200 text-blue-600 rounded-xl text-sm font-medium hover:bg-blue-50 transition-colors"
                  >
                    加载示例数据体验
                  </button>
                )}
              </div>
            </section>

            {/* Phase 2: Simulation Config */}
            <section className={cn(
              "bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition-opacity",
              !model && "opacity-50 pointer-events-none"
            )}>
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 font-bold text-sm">2</div>
                  <h2 className="font-semibold">模拟配置</h2>
                </div>
                <Settings2 className="w-5 h-5 text-slate-400" />
              </div>
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">开始日期</label>
                    <input 
                      type="date" 
                      value={params.startDate}
                      onChange={(e) => setParams({...params, startDate: e.target.value})}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">结束日期</label>
                    <input 
                      type="date" 
                      value={params.endDate}
                      onChange={(e) => setParams({...params, endDate: e.target.value})}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">目标订单数量</label>
                  <input 
                    type="number" 
                    value={params.totalOrders}
                    onChange={(e) => setParams({...params, totalOrders: Number(e.target.value)})}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">单设备日收入上限 (¥)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="不限制"
                    value={params.dailyDeviceRevenueMax || ''}
                    onChange={(e) => setParams({
                      ...params,
                      dailyDeviceRevenueMax: e.target.value === '' ? 0 : Number(e.target.value)
                    })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                  <p className="text-[10px] text-slate-400">
                    每台设备每天销售额不超过此值，例如填 200 表示单日单设备最高 200 元；设置后将关闭单日权重约束
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">单日设备权重最大偏差 (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="0.4"
                    value={params.dailyDeviceWeightMaxDeviation ?? 0.4}
                    onChange={(e) => setParams({
                      ...params,
                      dailyDeviceWeightMaxDeviation: e.target.value === '' ? 0 : Number(e.target.value)
                    })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                  <p className="text-[10px] text-slate-400">
                    逐日按配额生成，使每日设备销售额占比接近配置权重；填 0 关闭。建议每日订单 ≥ 250 单时偏差可控制在设定值附近
                  </p>
                </div>
                <button 
                  onClick={handleGenerate}
                  disabled={isGenerating || !model}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition-all mt-4 shadow-lg shadow-blue-200 active:scale-[0.98]"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      生成中...
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-current" />
                      开始模拟
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* Phase 3: Model Tuning */}
            {model && (
              <ModelTuner 
                model={model}
                weightsSeed={weightsSeed}
                onModelChange={(newModel) => setModel(newModel)} 
              />
            )}
          </div>

          {/* Right Column: Results & Analysis */}
          <div className="lg:col-span-8 space-y-8">
            {!model ? (
              <div className="h-full min-h-[400px] bg-white rounded-2xl border border-slate-200 border-dashed flex flex-col items-center justify-center text-slate-400 p-12 text-center">
                <Database className="w-16 h-16 mb-4 opacity-20" />
                <h3 className="text-lg font-medium text-slate-600">未训练模型</h3>
                <p className="max-w-xs mt-2">在左侧上传 CSV 文件，开始分析销售模式并生成虚拟数据。</p>
              </div>
            ) : (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8"
              >
                {/* Model Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                        <Clock className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">高峰时段</span>
                    </div>
                    <div className="text-2xl font-bold">
                      {[...hourChartData].sort((a, b) => b.probability - a.probability)[0]?.hour || '无'}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">销售密度最高的时段</p>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                        <Package className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">热门商品</span>
                    </div>
                    <div className="text-2xl font-bold truncate">
                      {topItemsData[0]?.name || '无'}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">最受欢迎的商品</p>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                        <Monitor className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">设备数量</span>
                    </div>
                    <div className="text-2xl font-bold">
                      {Object.keys(model.deviceDistByItem).length}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">唯一的自动售货机数量</p>
                  </div>
                </div>

                {/* Charts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="font-semibold flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-blue-500" />
                        每小时分布
                      </h3>
                      <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold uppercase">概率 %</span>
                    </div>
                    <div className="h-[240px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={hourChartData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis 
                            dataKey="hour" 
                            fontSize={10} 
                            tickLine={false} 
                            axisLine={false} 
                            interval={3}
                          />
                          <YAxis fontSize={10} tickLine={false} axisLine={false} />
                          <Tooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                            cursor={{ fill: '#f8fafc' }}
                          />
                          <Bar dataKey="probability" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="font-semibold flex items-center gap-2">
                        <FileJson className="w-4 h-4 text-emerald-500" />
                        热门商品组合
                      </h3>
                      <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold uppercase">受欢迎程度</span>
                    </div>
                    <div className="h-[240px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={topItemsData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {topItemsData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-2 space-y-2">
                      {topItemsData.map((item, i) => (
                        <div key={item.name} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                            <span className="text-slate-600 truncate max-w-[140px]">{item.name}</span>
                          </div>
                          <span className="font-mono font-bold text-slate-400">{(item.value * 100).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Generated Data Preview & Analysis */}
                <AnimatePresence>
                  {virtualData && (
                    <motion.section 
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="space-y-6"
                    >
                      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between bg-slate-50/50 gap-4">
                          <div className="flex items-center bg-slate-200/50 p-1 rounded-xl">
                            <button
                              onClick={() => setResultsTab('preview')}
                              className={cn(
                                "px-4 py-1.5 text-sm font-bold rounded-lg transition-all",
                                resultsTab === 'preview' 
                                  ? "bg-white text-blue-600 shadow-sm" 
                                  : "text-slate-500 hover:text-slate-700"
                              )}
                            >
                              数据预览
                            </button>
                            <button
                              onClick={() => setResultsTab('analysis')}
                              className={cn(
                                "px-4 py-1.5 text-sm font-bold rounded-lg transition-all",
                                resultsTab === 'analysis' 
                                  ? "bg-white text-blue-600 shadow-sm" 
                                  : "text-slate-500 hover:text-slate-700"
                              )}
                            >
                              数据分析
                            </button>
                          </div>
                          
                          <div className="flex items-center gap-4">
                            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">
                              {virtualData.length} 条订单
                            </span>
                            <button 
                              onClick={handleDownload}
                              className="flex items-center gap-2 text-sm font-bold text-blue-600 hover:text-blue-700 transition-colors"
                            >
                              <Download className="w-4 h-4" />
                              导出 CSV
                            </button>
                          </div>
                        </div>

                        {resultsTab === 'preview' ? (
                          <>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-sm">
                                <thead>
                                  <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold tracking-widest">
                                    <th className="px-6 py-4">订单 ID</th>
                                    <th className="px-6 py-4">支付时间</th>
                                    <th className="px-6 py-4">商品名称</th>
                                    <th className="px-6 py-4">设备 ID</th>
                                    <th className="px-6 py-4 text-right">金额</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                  {virtualData.slice(0, 10).map((order) => (
                                    <tr key={order.order_id} className="hover:bg-slate-50/50 transition-colors">
                                      <td className="px-6 py-4 font-mono text-[11px] text-slate-400">{order.order_id}</td>
                                      <td className="px-6 py-4 whitespace-nowrap">{order.pay_time}</td>
                                      <td className="px-6 py-4 font-medium">{order.item_name}</td>
                                      <td className="px-6 py-4 text-slate-500">{order.device_id}</td>
                                      <td className="px-6 py-4 text-right font-mono font-bold text-blue-600">¥{order.amount.toFixed(2)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            {virtualData.length > 10 && (
                              <div className="p-4 text-center border-t border-slate-100 text-xs text-slate-400 italic">
                                显示前 10 条记录（共 {virtualData.length} 条）。下载 CSV 获取完整数据集。
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="p-6 bg-slate-50/30">
                            <DataAnalysis data={virtualData} model={model} />
                          </div>
                        )}
                      </div>
                    </motion.section>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </div>
        </div>
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 py-12 border-t border-slate-200 mt-12">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 text-slate-400">
            <RefreshCw className="w-4 h-4" />
            <span className="text-sm font-medium">虚拟销售模拟引擎</span>
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-500">
            <a href="#" className="hover:text-blue-600 transition-colors">文档</a>
            <a href="#" className="hover:text-blue-600 transition-colors">隐私政策</a>
            <a href="#" className="hover:text-blue-600 transition-colors">技术支持</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
