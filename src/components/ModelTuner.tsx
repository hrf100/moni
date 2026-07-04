import React, { useState, useEffect, useMemo } from 'react';
import { SimulationModel } from '../types';
import { calculateGlobalDists, calibrateDeviceDistToTarget, calculateDeviceRevenueDist } from '../lib/simulator';
import { Clock, Tag, Save, RotateCcw, ChevronDown, ChevronUp, Smartphone, Download, Trash2, FolderOpen, Plus } from 'lucide-react';
import { cn } from '../lib/utils';

interface SavedConfig {
  id: string;
  name: string;
  timestamp: number;
  hourDist: Record<number, number>;
  itemDistByHour: Record<number, Record<string, number>>;
  deviceDistByItem: Record<string, Record<string, number>>;
}

function normalizeHourDist(hourDist: Record<string | number, number>): Record<number, number> {
  const result: Record<number, number> = {};
  Object.entries(hourDist || {}).forEach(([hour, prob]) => {
    result[Number(hour)] = prob;
  });
  return result;
}

function normalizeItemDistByHour(
  itemDistByHour: Record<string | number, Record<string, number>>
): Record<number, Record<string, number>> {
  const result: Record<number, Record<string, number>> = {};
  Object.entries(itemDistByHour || {}).forEach(([hour, items]) => {
    result[Number(hour)] = items;
  });
  return result;
}

function buildModelFromConfig(baseModel: SimulationModel, config: Partial<SavedConfig>): SimulationModel {
  return {
    ...baseModel,
    hourDist: normalizeHourDist(config.hourDist || {}),
    itemDistByHour: normalizeItemDistByHour(config.itemDistByHour || {}),
    deviceDistByItem: JSON.parse(JSON.stringify(config.deviceDistByItem || {})),
  };
}

function formatItemPrice(model: SimulationModel, item: string): string {
  const dist = model.amountDistByItem?.[item];
  if (dist && Object.keys(dist).length > 0) {
    const prices = Object.keys(dist).map(Number).sort((a, b) => a - b);
    if (prices.length === 1) return `¥${prices[0].toFixed(2)}`;
    return prices.map(p => `¥${p.toFixed(2)}`).join(' / ');
  }
  const avg = model.avgAmountByItem?.[item];
  return avg != null ? `¥${avg.toFixed(2)}` : '-';
}

interface ModelTunerProps {
  model: SimulationModel;
  weightsSeed: number;
  onModelChange: (newModel: SimulationModel) => void;
}

const STORAGE_KEY = 'model_tuner_configs';

const ModelTuner: React.FC<ModelTunerProps> = ({ model, weightsSeed, onModelChange }) => {
  const [localModel, setLocalModel] = useState<SimulationModel>(JSON.parse(JSON.stringify(model)));
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'hours' | 'items' | 'devices'>('hours');
  const [deviceWeights, setDeviceWeights] = useState<Record<string, number>>({});
  const [initialDeviceDist, setInitialDeviceDist] = useState<Record<string, number>>({});
  const [itemWeights, setItemWeights] = useState<Record<string, number>>({});
  const [initialItemDist, setInitialItemDist] = useState<Record<string, number>>({});
  const [savedConfigs, setSavedConfigs] = useState<SavedConfig[]>([]);
  const [configName, setConfigName] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [newDeviceInput, setNewDeviceInput] = useState('');
  const [deviceAddError, setDeviceAddError] = useState('');
  const [deviceCalibInfo, setDeviceCalibInfo] = useState('');
  const [customDevices, setCustomDevices] = useState<Set<string>>(new Set());

  const trimmedDeviceInput = newDeviceInput.trim();
  const isDuplicateDevice = trimmedDeviceInput !== '' && deviceWeights[trimmedDeviceInput] !== undefined;

  const sortedItemWeights = useMemo(() => {
    return Object.entries(itemWeights).sort((a, b) => b[1] - a[1]);
  }, [itemWeights]);

  const getGlobalDists = (m: SimulationModel) => calculateGlobalDists(m);

  const syncWeightsFromModel = (m: SimulationModel) => {
    const { itemDist } = getGlobalDists(m);
    const deviceRevenueDist = calculateDeviceRevenueDist(m);
    setDeviceWeights(deviceRevenueDist);
    setInitialDeviceDist(deviceRevenueDist);
    setItemWeights(itemDist);
    setInitialItemDist(itemDist);
    setCustomDevices(new Set());
    setNewDeviceInput('');
    setDeviceAddError('');
    setDeviceCalibInfo('');
  };

  // Load saved configs from localStorage
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setSavedConfigs(JSON.parse(stored));
      } catch (e) {
        console.error('Failed to load saved configs');
      }
    }
  }, []);

  // 上传新数据时重置权重 UI；应用调整时不触发（避免覆盖用户刚设置的权重）
  useEffect(() => {
    setLocalModel(JSON.parse(JSON.stringify(model)));
    syncWeightsFromModel(model);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weightsSeed]);

  // 应用调整 / 加载配置后同步 localModel
  useEffect(() => {
    setLocalModel(JSON.parse(JSON.stringify(model)));
  }, [model]);

  // Save config to localStorage
  const saveConfig = (name: string, modelToSave?: SimulationModel) => {
    const source = modelToSave ?? localModel;
    const config: SavedConfig = {
      id: Date.now().toString(),
      name,
      timestamp: Date.now(),
      hourDist: { ...source.hourDist },
      itemDistByHour: JSON.parse(JSON.stringify(source.itemDistByHour)),
      deviceDistByItem: JSON.parse(JSON.stringify(source.deviceDistByItem)),
    };
    const newConfigs = [config, ...savedConfigs.filter(c => c.name !== name)];
    setSavedConfigs(newConfigs);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfigs));
    setShowSaveModal(false);
    setConfigName('');
  };

  // Load config
  const loadConfig = (config: SavedConfig) => {
    const newModel = buildModelFromConfig(model, config);
    setLocalModel(newModel);
    onModelChange(newModel);
    syncWeightsFromModel(newModel);
    setShowLoadModal(false);
  };

  // Delete config
  const deleteConfig = (id: string) => {
    const newConfigs = savedConfigs.filter(c => c.id !== id);
    setSavedConfigs(newConfigs);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfigs));
  };

  // Export current config as JSON file
  const exportConfig = async () => {
    const config = {
      name: configName || `配置_${formatDate(new Date())}`,
      timestamp: Date.now(),
      hourDist: localModel.hourDist,
      itemDistByHour: localModel.itemDistByHour,
      deviceDistByItem: localModel.deviceDistByItem,
    };
    const content = JSON.stringify(config, null, 2);

    if ('showSaveFilePicker' in window) {
      try {
        const filename = `${config.name}.json`;
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: 'JSON 文件',
            accept: { 'application/json': ['.json'] }
          }]
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        setShowSaveModal(false);
        setConfigName('');
        return;
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('保存失败:', err);
        }
        return;
      }
    }

    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setShowSaveModal(false);
    setConfigName('');
  };

  // Import config from JSON file
  const importConfig = async (e: React.ChangeEvent<HTMLInputElement>) => {
    let file: File | undefined = e.target.files?.[0];

    if (!file && 'showOpenFilePicker' in window) {
      try {
        const [handle] = await (window as any).showOpenFilePicker({
          types: [{
            description: 'JSON 文件',
            accept: { 'application/json': ['.json'] }
          }]
        });
        file = await handle.getFile();
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('选择文件失败:', err);
        }
        return;
      }
    }

    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const config = JSON.parse(evt.target?.result as string);
        if (!config.hourDist || !config.itemDistByHour || !config.deviceDistByItem) {
          throw new Error('配置文件缺少必要字段（hourDist / itemDistByHour / deviceDistByItem）');
        }
        const newModel = buildModelFromConfig(model, config);
        setLocalModel(newModel);
        onModelChange(newModel);
        syncWeightsFromModel(newModel);
        if (config.name) {
          saveConfig(config.name, newModel);
        }
        setShowLoadModal(false);
      } catch (err) {
        console.error('导入配置文件失败:', err);
        alert(`导入配置文件失败：${err instanceof Error ? err.message : '未知错误'}`);
      }
    };
    reader.onerror = () => {
      alert('读取文件失败，请重试');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const formatDate = (date: Date) => {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

  const handleHourChange = (hour: number, value: string) => {
    const numValue = parseFloat(value) / 100;
    if (isNaN(numValue)) return;

    const newHourDist = { ...localModel.hourDist, [hour]: numValue };
    setLocalModel({ ...localModel, hourDist: newHourDist });
  };

  const handleItemWeightChange = (item: string, value: string) => {
    const numValue = parseFloat(value) / 100;
    if (isNaN(numValue)) return;
    setItemWeights(prev => ({ ...prev, [item]: numValue }));
  };

  const handleDeviceWeightChange = (device: string, value: string) => {
    const numValue = parseFloat(value) / 100;
    if (isNaN(numValue)) return;
    setDeviceWeights(prev => ({ ...prev, [device]: numValue }));
  };

  const handleAddDevice = () => {
    const deviceId = trimmedDeviceInput;
    if (!deviceId) return;
    if (deviceWeights[deviceId] !== undefined) {
      setDeviceAddError(`设备编号「${deviceId}」已存在，请勿重复添加`);
      return;
    }
    setDeviceWeights(prev => ({ ...prev, [deviceId]: 0 }));
    setInitialDeviceDist(prev => ({ ...prev, [deviceId]: 0 }));
    setCustomDevices(prev => new Set(prev).add(deviceId));
    setNewDeviceInput('');
    setDeviceAddError('');
  };

  const handleRemoveDevice = (device: string) => {
    if (!customDevices.has(device)) return;
    setDeviceWeights(prev => {
      const next = { ...prev };
      delete next[device];
      return next;
    });
    setInitialDeviceDist(prev => {
      const next = { ...prev };
      delete next[device];
      return next;
    });
    setCustomDevices(prev => {
      const next = new Set(prev);
      next.delete(device);
      return next;
    });
  };

  const handleSave = () => {
    // 1. Normalize hour distribution
    const hourValues = Object.values(localModel.hourDist) as number[];
    const totalHour = hourValues.reduce((sum, val) => sum + val, 0);
    const normalizedHourDist = { ...localModel.hourDist };
    
    if (totalHour > 0) {
      Object.keys(normalizedHourDist).forEach(hour => {
        const h = parseInt(hour);
        normalizedHourDist[h] = (normalizedHourDist[h] as number) / totalHour;
      });
    }

    // 2. Apply item weights and re-normalize itemDistByHour
    const newItemDistByHour = JSON.parse(JSON.stringify(localModel.itemDistByHour));
    Object.keys(newItemDistByHour).forEach(h => {
      const hour = parseInt(h);
      const dist = newItemDistByHour[hour];
      let totalWeight = 0;
      
      Object.keys(dist).forEach(item => {
        const oldGlobalProb = initialItemDist[item] || 0.01;
        const newGlobalProb = itemWeights[item] || 0;
        const multiplier = oldGlobalProb > 0 ? newGlobalProb / oldGlobalProb : 1.0;
        
        dist[item] *= multiplier;
        totalWeight += dist[item];
      });

      if (totalWeight > 0) {
        Object.keys(dist).forEach(item => {
          dist[item] /= totalWeight;
        });
      }
    });

    // 3. 迭代校准设备权重，使全局边际分布逼近目标
    const deviceTargetSum = Object.values(deviceWeights).reduce((sum, val) => sum + val, 0);
    if (deviceTargetSum <= 0) {
      alert('设备权重总和不能为 0，请至少为一台设备设置权重');
      return;
    }
    const normalizedDeviceTarget: Record<string, number> = {};
    Object.entries(deviceWeights).forEach(([device, weight]) => {
      normalizedDeviceTarget[device] = weight / deviceTargetSum;
    });

    const interimModel = {
      ...localModel,
      hourDist: normalizedHourDist,
      itemDistByHour: newItemDistByHour,
    };
    const { itemDist } = getGlobalDists(interimModel);
    const { dist: newDeviceDistByItem, maxDeviation, achieved } = calibrateDeviceDistToTarget(
      localModel.deviceDistByItem,
      itemDist,
      normalizedDeviceTarget,
      localModel.avgAmountByItem
    );

    const finalModel = { 
      ...interimModel, 
      deviceDistByItem: newDeviceDistByItem
    };
    onModelChange(finalModel);
    setLocalModel(finalModel);
    
    setInitialItemDist(itemDist);
    setInitialDeviceDist(achieved);
    setDeviceWeights(normalizedDeviceTarget);
    setCustomDevices(new Set());
    setDeviceCalibInfo(
      `设备销售额权重已校准，模型最大偏差 ${(maxDeviation * 100).toFixed(2)}%`
    );
  };

  const handleReset = () => {
    setLocalModel(JSON.parse(JSON.stringify(model)));
    syncWeightsFromModel(model);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <button 
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-6 flex items-center justify-between hover:bg-slate-50 transition-colors border-b border-slate-100"
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center text-amber-600 font-bold text-sm">3</div>
          <h2 className="font-semibold text-slate-800">模型高级微调</h2>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-400 font-medium">调整概率分布与价格</span>
          {isExpanded ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
        </div>
      </button>

      {isExpanded && (
        <div className="p-6 space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
          {/* Tabs */}
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('hours')}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-all",
                activeTab === 'hours' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <Clock size={16} />
              时间分布 (%)
            </button>
            <button
              onClick={() => setActiveTab('items')}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-all", activeTab === 'items' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <Tag size={16} />
              商品权重
              <span className="text-[10px] font-normal text-slate-400">({Object.keys(itemWeights).length} 种)</span>
            </button>
            <button
              onClick={() => setActiveTab('devices')}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-all", activeTab === 'devices' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              <Smartphone size={16} />
              设备权重
              <span className="text-[10px] font-normal text-slate-400">(销售额占比)</span>
              <span className="text-[10px] font-normal text-slate-400">({Object.keys(deviceWeights).length} 台)</span>
            </button>
          </div>

          {/* Content */}
          <div className="max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
            {activeTab === 'hours' ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-4">
                {Array.from({ length: 24 }).map((_, hour) => (
                  <div key={hour} className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{hour}:00</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={(localModel.hourDist[hour] * 100).toFixed(1)}
                        onChange={(e) => handleHourChange(hour, e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none pr-6"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">%</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : activeTab === 'items' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 font-medium sticky top-0 bg-white pb-2 z-10">
                  共 <span className="font-bold text-indigo-600">{Object.keys(itemWeights).length}</span> 种商品
                  <span className="text-slate-400 ml-2">· 价格为样本真实售价</span>
                </p>
                <table className="w-full text-sm">
                  <thead className="sticky top-8 bg-white z-10">
                    <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-100">
                      <th className="text-left py-2 pr-3 w-auto">商品名称</th>
                      <th className="text-right py-2 px-2 w-[88px]">价格</th>
                      <th className="text-right py-2 w-[72px]">权重</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {sortedItemWeights.map(([item, weight]) => (
                      <tr key={item} className="hover:bg-slate-50/50 align-top">
                        <td className="py-3 pr-3">
                          <span className="text-sm font-medium text-slate-700 break-words leading-relaxed">{item}</span>
                        </td>
                        <td className="py-3 px-2 text-right whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 bg-amber-50 text-amber-700 rounded-md text-xs font-mono font-bold">
                            {formatItemPrice(localModel, item)}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="relative w-full">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={((weight as number) * 100).toFixed(1)}
                              onChange={(e) => handleItemWeightChange(item, e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none text-right font-mono pr-6"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 font-medium sticky top-0 bg-white pb-2 z-10">
                  共 <span className="font-bold text-cyan-600">{Object.keys(deviceWeights).length}</span> 台设备
                </p>
                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="输入设备编号，如 YJ1229007835"
                      value={newDeviceInput}
                      onChange={(e) => {
                        setNewDeviceInput(e.target.value);
                        setDeviceAddError('');
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && !isDuplicateDevice && handleAddDevice()}
                      className={cn(
                        "flex-1 bg-white border rounded-lg px-3 py-2 text-sm focus:ring-2 outline-none font-mono",
                        isDuplicateDevice || deviceAddError
                          ? "border-red-300 focus:ring-red-400"
                          : "border-slate-200 focus:ring-blue-500"
                      )}
                    />
                    <button
                      onClick={handleAddDevice}
                      disabled={!trimmedDeviceInput || isDuplicateDevice}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-sm font-bold flex items-center gap-1.5 transition-all"
                    >
                      <Plus size={16} />
                      添加
                    </button>
                  </div>
                  {isDuplicateDevice && (
                    <p className="text-xs text-red-500 font-medium">
                      设备编号「{trimmedDeviceInput}」已存在
                    </p>
                  )}
                  {deviceAddError && !isDuplicateDevice && (
                    <p className="text-xs text-red-500 font-medium">{deviceAddError}</p>
                  )}
                </div>
                {Object.entries(deviceWeights).length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">暂无设备，请手动添加设备编号</p>
                ) : (
                  Object.entries(deviceWeights).map(([device, weight]) => (
                    <div key={device} className="flex items-center justify-between gap-4 p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {customDevices.has(device) && (
                          <span className="shrink-0 text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">新增</span>
                        )}
                        <span className="text-sm font-medium text-slate-700 truncate font-mono">{device}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative w-24">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={((weight as number) * 100).toFixed(2)}
                            onChange={(e) => handleDeviceWeightChange(device, e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none text-right font-mono pr-6"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">%</span>
                        </div>
                        {customDevices.has(device) && (
                          <button
                            onClick={() => handleRemoveDevice(device)}
                            className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                            title="移除设备"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
            <button
              onClick={handleSave}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-sm shadow-blue-200"
            >
              <Save size={18} />
              应用调整
            </button>
            <button
              onClick={handleReset}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all"
            >
              <RotateCcw size={18} />
            </button>
            <button
              onClick={() => setShowSaveModal(true)}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all"
              title="保存配置"
            >
              <Download size={18} />
            </button>
            <button
              onClick={() => setShowLoadModal(true)}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all"
              title="加载配置"
            >
              <FolderOpen size={18} />
            </button>
          </div>
          <p className="text-[10px] text-slate-400 text-center italic">
            提示：设备权重表示销售额占比；应用调整后会校准各商品下的设备分布以匹配目标。
          </p>
          {deviceCalibInfo && (
            <p className="text-[10px] text-emerald-600 text-center font-medium">{deviceCalibInfo}</p>
          )}
        </div>
      )}

      {/* Save Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowSaveModal(false)}>
          <div className="bg-white rounded-2xl p-6 w-80 shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4">保存配置</h3>
            <input
              type="text"
              placeholder="输入配置名称"
              value={configName}
              onChange={e => setConfigName(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-4 py-2 mb-4 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <div className="flex gap-3">
              <button
                onClick={exportConfig}
                className="flex-1 py-2 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50"
              >
                导出文件
              </button>
              <button
                onClick={() => saveConfig(configName || `配置_${Date.now()}`)}
                className="flex-1 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700"
              >
                保存本地
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Load Modal */}
      {showLoadModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowLoadModal(false)}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-xl max-h-[500px] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4">加载配置</h3>
            
            <div className="mb-4">
              <label className="block w-full py-2 border-2 border-dashed border-slate-200 rounded-xl text-center text-sm text-slate-500 cursor-pointer hover:border-blue-400 hover:bg-blue-50">
                <input type="file" accept=".json" onChange={importConfig} className="hidden" />
                点击选择 JSON 文件导入
              </label>
            </div>

            {savedConfigs.length > 0 && (
              <div className="flex-1 overflow-y-auto space-y-2">
                <p className="text-xs text-slate-400 font-bold">已保存的配置：</p>
                {savedConfigs.map(config => (
                  <div key={config.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                    <div className="flex-1 cursor-pointer" onClick={() => loadConfig(config)}>
                      <p className="text-sm font-medium text-slate-700">{config.name}</p>
                      <p className="text-xs text-slate-400">{formatDate(new Date(config.timestamp))}</p>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteConfig(config.id); }}
                      className="p-2 text-red-400 hover:text-red-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            
            <button
              onClick={() => setShowLoadModal(false)}
              className="mt-4 w-full py-2 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50"
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default ModelTuner;
