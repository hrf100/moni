import Papa from 'papaparse';
import { format, parse, getHours, differenceInSeconds, eachDayOfInterval, startOfDay } from 'date-fns';
import { RealOrder, SimulationModel, SimulationParams, VirtualOrder } from '../types';

/**
 * Extracts probability models from real order data
 */
export function learnFromData(data: RealOrder[]): SimulationModel {
  const hourCounts: Record<number, number> = {};
  const itemCountsByHour: Record<number, Record<string, number>> = {};
  const deviceCountsByItem: Record<string, Record<string, number>> = {};
  const amountCountsByItem: Record<string, Record<number, number>> = {};

  // Initialize
  for (let i = 0; i < 24; i++) {
    hourCounts[i] = 0;
    itemCountsByHour[i] = {};
  }

  // Common date formats to try
  const dateFormats = [
    'yyyy-MM-dd HH:mm:ss',
    'yyyy/MM/dd HH:mm:ss',
    'yyyy-MM-dd HH:mm',
    'yyyy/MM/dd HH:mm',
    'MM/dd/yyyy HH:mm:ss',
    'dd/MM/yyyy HH:mm:ss'
  ];

  data.forEach((rawOrder) => {
    try {
      // Normalize keys (handle potential BOM or case differences)
      const order: any = {};
      Object.keys(rawOrder).forEach(key => {
        const normalizedKey = key.trim().toLowerCase();
        order[normalizedKey] = (rawOrder as any)[key];
      });

      const payTime = order.pay_time || order.paytime || order['支付时间'] || order['下单时间'] || order['交易时间'] || order['时间'] || order['日期'] || order['订单时间'] || order['创建时间'] || order['订单创建时间'] || order.date || order.time || order.datetime || order.created_at || order.timestamp || order['付款时间'];
      const itemName = order.item_name || order.itemname || order['商品名称'] || order['商品'] || order.item || order.product || order['产品名称'] || '未知商品';
      const deviceId = order.device_id || order.deviceid || order['设备id'] || order['设备编号'] || order['机器编号'] || order.device || '未知设备';
      const amount = Number(order.amount || order.price || order['金额'] || order['交易价格'] || order['销售价格'] || order['价格'] || order.total || order['总金额'] || order.money || order['支付金额']) || 0;

      if (!payTime) return;

      const payTimeStr = String(payTime).trim();
      let date: Date | null = null;
      
      for (const fmt of dateFormats) {
        const parsed = parse(payTimeStr, fmt, new Date());
        if (!isNaN(parsed.getTime())) {
          date = parsed;
          break;
        }
      }

      // Fallback to native Date parsing if date-fns fails
      if (!date || isNaN(date.getTime())) {
        // Handle Excel serial date (e.g., 45000 means 2023-03-15)
        if (/^\d+(\.\d+)?$/.test(payTimeStr)) {
          const excelDate = Number(payTimeStr);
          // Excel dates start from 1899-12-30
          const excelDateObj = new Date((excelDate - 25569) * 86400 * 1000);
          if (!isNaN(excelDateObj.getTime())) {
            date = excelDateObj;
          }
        } else {
          // Try parsing as timestamp if it's a number
          if (/^\d+$/.test(payTimeStr)) {
            const ts = Number(payTimeStr);
            // Handle both seconds and milliseconds
            const nativeDate = new Date(ts > 10000000000 ? ts : ts * 1000);
            if (!isNaN(nativeDate.getTime())) {
              date = nativeDate;
            }
          } else {
            const nativeDate = new Date(payTimeStr);
            if (!isNaN(nativeDate.getTime())) {
              date = nativeDate;
            }
          }
        }
      }

      if (!date || isNaN(date.getTime())) return;

      const hour = getHours(date);
      const item = String(itemName);
      const device = String(deviceId);

      // Hour distribution
      hourCounts[hour]++;

      // Item distribution by hour
      itemCountsByHour[hour][item] = (itemCountsByHour[hour][item] || 0) + 1;

      // Device distribution by item
      if (!deviceCountsByItem[item]) deviceCountsByItem[item] = {};
      deviceCountsByItem[item][device] = (deviceCountsByItem[item][device] || 0) + 1;

      // Amount stats - collect actual prices from sample data
      if (amount > 0) {
        const price = Number(amount.toFixed(2));
        if (!amountCountsByItem[item]) amountCountsByItem[item] = {};
        amountCountsByItem[item][price] = (amountCountsByItem[item][price] || 0) + 1;
      }
    } catch (e) {
      console.error('Error parsing order:', rawOrder, e);
    }
  });

  // Convert counts to probabilities
  const totalOrders = Object.values(hourCounts).reduce((a, b) => a + b, 0);
  if (totalOrders === 0) {
    const availableColumns = data.length > 0 ? Object.keys(data[0]).join(', ') : '无';
    throw new Error(`未找到有效订单数据。文件中的列名: ${availableColumns}\n\n请确保包含时间列（如 "pay_time"、"支付时间"、"交易时间" 等），且日期格式正确（如 2023-01-01 12:00:00）。`);
  }

  const hourDist: Record<number, number> = {};
  Object.keys(hourCounts).forEach((h) => {
    hourDist[Number(h)] = hourCounts[Number(h)] / totalOrders;
  });

  const itemDistByHour: Record<number, Record<string, number>> = {};
  Object.keys(itemCountsByHour).forEach((h) => {
    const hour = Number(h);
    const items = itemCountsByHour[hour];
    const hourTotal = Object.values(items).reduce((a, b) => a + b, 0);
    itemDistByHour[hour] = {};
    Object.keys(items).forEach((item) => {
      itemDistByHour[hour][item] = items[item] / hourTotal;
    });
  });

  const deviceDistByItem: Record<string, Record<string, number>> = {};
  Object.keys(deviceCountsByItem).forEach((item) => {
    const devices = deviceCountsByItem[item];
    const itemTotal = Object.values(devices).reduce((a, b) => a + b, 0);
    deviceDistByItem[item] = {};
    Object.keys(devices).forEach((device) => {
      deviceDistByItem[item][device] = devices[device] / itemTotal;
    });
  });

  const amountDistByItem: Record<string, Record<number, number>> = {};
  const avgAmountByItem: Record<string, number> = {};
  Object.keys(amountCountsByItem).forEach((item) => {
    const prices = amountCountsByItem[item];
    const total = Object.values(prices).reduce((a, b) => a + b, 0);
    amountDistByItem[item] = {};
    let sum = 0;
    Object.entries(prices).forEach(([price, count]) => {
      const p = Number(price);
      amountDistByItem[item][p] = count / total;
      sum += p * count;
    });
    avgAmountByItem[item] = sum / total;
  });

  return { hourDist, itemDistByHour, deviceDistByItem, amountDistByItem, avgAmountByItem };
}

/** 从模型计算全局商品/设备边际分布 */
export function calculateGlobalDists(m: SimulationModel) {
  const itemDist: Record<string, number> = {};
  Object.entries(m.hourDist).forEach(([h, hProb]) => {
    const hour = parseInt(h);
    const items = m.itemDistByHour[hour] || {};
    Object.entries(items).forEach(([item, iProb]) => {
      itemDist[item] = (itemDist[item] || 0) + (hProb as number) * (iProb as number);
    });
  });

  const deviceDist: Record<string, number> = {};
  Object.entries(m.deviceDistByItem).forEach(([item, dDist]) => {
    const iProb = itemDist[item] || 0;
    Object.entries(dDist).forEach(([device, dProb]) => {
      deviceDist[device] = (deviceDist[device] || 0) + iProb * (dProb as number);
    });
  });

  return { itemDist, deviceDist };
}

/** 从模型计算全局设备销售额占比（权重语义：占总额百分比） */
export function calculateDeviceRevenueDist(m: SimulationModel): Record<string, number> {
  const { itemDist } = calculateGlobalDists(m);
  const raw: Record<string, number> = {};

  Object.entries(m.deviceDistByItem).forEach(([item, deviceDist]) => {
    const itemProb = itemDist[item] || 0;
    const avgAmount = m.avgAmountByItem[item] || 0;
    Object.entries(deviceDist).forEach(([device, deviceProb]) => {
      raw[device] = (raw[device] || 0) + itemProb * (deviceProb as number) * avgAmount;
    });
  });

  const total = Object.values(raw).reduce((sum, val) => sum + val, 0);
  if (total <= 0) return {};

  const share: Record<string, number> = {};
  Object.entries(raw).forEach(([device, val]) => {
    share[device] = val / total;
  });
  return share;
}

function computeDeviceRevenueMarginal(
  deviceDistByItem: Record<string, Record<string, number>>,
  itemDist: Record<string, number>,
  avgAmountByItem: Record<string, number>
): Record<string, number> {
  const raw: Record<string, number> = {};
  Object.entries(deviceDistByItem).forEach(([item, dDist]) => {
    const iProb = itemDist[item] || 0;
    const avgAmt = avgAmountByItem[item] || 0;
    Object.entries(dDist).forEach(([device, prob]) => {
      raw[device] = (raw[device] || 0) + iProb * (prob as number) * avgAmt;
    });
  });
  const total = Object.values(raw).reduce((sum, val) => sum + val, 0);
  if (total <= 0) return {};
  const share: Record<string, number> = {};
  Object.entries(raw).forEach(([device, val]) => {
    share[device] = val / total;
  });
  return share;
}

/**
 * 迭代校准 deviceDistByItem，使全局设备销售额占比逼近目标权重
 */
export function calibrateDeviceDistToTarget(
  deviceDistByItem: Record<string, Record<string, number>>,
  itemDist: Record<string, number>,
  targetDeviceDist: Record<string, number>,
  avgAmountByItem: Record<string, number>,
  maxIterations = 100,
  tolerance = 0.0001
): { dist: Record<string, Record<string, number>>; maxDeviation: number; achieved: Record<string, number> } {
  const dist: Record<string, Record<string, number>> = JSON.parse(JSON.stringify(deviceDistByItem));
  const items = Object.keys(dist);
  const devices = Object.keys(targetDeviceDist);

  items.forEach(item => {
    if (!dist[item]) dist[item] = {};
    devices.forEach(device => {
      if (dist[item][device] === undefined && (targetDeviceDist[device] || 0) > 0) {
        dist[item][device] = (targetDeviceDist[device] || 0) / Math.max(items.length, 1);
      }
    });
  });

  let maxDeviation = Infinity;
  for (let iter = 0; iter < maxIterations; iter++) {
    const achieved = computeDeviceRevenueMarginal(dist, itemDist, avgAmountByItem);
    maxDeviation = 0;
    devices.forEach(device => {
      const target = targetDeviceDist[device] || 0;
      const current = achieved[device] || 0;
      maxDeviation = Math.max(maxDeviation, Math.abs(target - current));
    });

    if (maxDeviation < tolerance) break;

    devices.forEach(device => {
      const target = targetDeviceDist[device] || 0;
      const current = achieved[device] || 0;
      let factor = 1;
      if (target <= 0 && current > 0) {
        factor = 0.01;
      } else if (current > 1e-12) {
        factor = target / current;
      } else if (target > 0) {
        factor = 100;
      }
      factor = Math.pow(factor, 0.75);

      items.forEach(item => {
        if (!dist[item]) dist[item] = {};
        if (dist[item][device] !== undefined) {
          dist[item][device] *= factor;
        } else if (target > 0) {
          dist[item][device] = (target / Math.max(items.length, 1)) * 0.01;
        }
      });
    });

    items.forEach(item => {
      const d = dist[item];
      const total = Object.values(d).reduce((sum, val) => sum + (val as number), 0);
      if (total > 0) {
        Object.keys(d).forEach(device => { d[device] /= total; });
      }
    });
  }

  const achieved = computeDeviceRevenueMarginal(dist, itemDist, avgAmountByItem);
  maxDeviation = devices.length > 0
    ? Math.max(...devices.map(d => Math.abs((targetDeviceDist[d] || 0) - (achieved[d] || 0))))
    : 0;

  return { dist, maxDeviation, achieved };
}

/**
 * Generates a 32-character order ID
 * 14 chars (YmdHis) + 10 chars (Unix TS) + 8 chars (Rand)
 */
function generateOrderId(date: Date): string {
  const ymdhis = format(date, 'yyyyMMddHHmmss');
  const ts = Math.floor(date.getTime() / 1000).toString().padStart(10, '0');
  const rand = Math.floor(Math.random() * 100000000).toString().padStart(8, '0');
  return `${ymdhis}${ts}${rand}`;
}

/** 最大余数法：将 total 按权重分配为整数配额，保证总和精确等于 total */
export function allocateQuota(weights: Record<string, number>, total: number): Record<string, number> {
  const keys = Object.keys(weights);
  if (total <= 0 || keys.length === 0) return {};

  const weightSum = keys.reduce((sum, key) => sum + (weights[key] || 0), 0);
  if (weightSum <= 0) return {};

  const entries = keys.map((key) => {
    const exact = ((weights[key] || 0) / weightSum) * total;
    const count = Math.floor(exact);
    return { key, count, remainder: exact - count };
  });

  let assigned = entries.reduce((sum, entry) => sum + entry.count, 0);
  const remaining = total - assigned;
  entries.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < remaining; i++) {
    entries[i % entries.length].count++;
  }

  const result: Record<string, number> = {};
  entries.forEach(({ key, count }) => {
    result[key] = count;
  });
  return result;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

type OrderAssignment = { item: string; device: string };

/**
 * 按商品-设备联合分布配额生成订单序列。
 * 必须先确定 (item, device) 再生成订单；若先选设备再选商品，会在多设备共有
 * 的热销品（如妇炎洁）上造成全局商品占比严重失真。
 */
function buildJointOrderAssignments(model: SimulationModel, totalOrders: number): OrderAssignment[] {
  const { itemDist } = calculateGlobalDists(model);
  const pairWeights: Record<string, number> = {};
  const pairMeta: Record<string, OrderAssignment> = {};

  Object.entries(model.deviceDistByItem).forEach(([item, deviceDist]) => {
    const itemProb = itemDist[item] || 0;
    if (itemProb <= 0) return;

    Object.entries(deviceDist).forEach(([device, deviceProb]) => {
      const weight = itemProb * (deviceProb as number);
      if (weight <= 0) return;
      const key = `${item}\0${device}`;
      pairWeights[key] = weight;
      pairMeta[key] = { item, device };
    });
  });

  const quota = allocateQuota(pairWeights, totalOrders);
  const queue: OrderAssignment[] = [];
  Object.entries(quota).forEach(([key, count]) => {
    const assignment = pairMeta[key];
    if (!assignment || count <= 0) return;
    for (let i = 0; i < count; i++) {
      queue.push(assignment);
    }
  });

  return shuffleArray(queue);
}

function enumerateDayKeys(start: Date, end: Date): string[] {
  const rangeStart = startOfDay(start);
  const rangeEnd = startOfDay(end);
  if (rangeEnd < rangeStart) {
    return [format(rangeStart, 'yyyy-MM-dd')];
  }
  return eachDayOfInterval({ start: rangeStart, end: rangeEnd }).map((day) =>
    format(day, 'yyyy-MM-dd')
  );
}

function pickOrderTimeOnDay(dayKey: string, hourDist: Record<number, number>): Date {
  const hour = Number(weightedRandom(hourDist));
  const orderDate = parse(`${dayKey} 00:00:00`, 'yyyy-MM-dd HH:mm:ss', new Date());
  orderDate.setHours(hour);
  orderDate.setMinutes(Math.floor(Math.random() * 60));
  orderDate.setSeconds(Math.floor(Math.random() * 60));
  return orderDate;
}

/**
 * 按日拆分订单并逐日做 (商品, 设备) 联合配额，使每日设备销售额占比接近全局目标。
 * 理论偏差上限约 100 / 当日订单数（百分点）；订单量不足时无法压到极低偏差。
 */
function generateDailyBalancedOrders(
  model: SimulationModel,
  totalOrders: number,
  dayKeys: string[]
): VirtualOrder[] {
  if (dayKeys.length === 0) return [];

  const ordersPerDay = allocateQuota(
    Object.fromEntries(dayKeys.map((day) => [day, 1])),
    totalOrders
  );

  const orders: VirtualOrder[] = [];
  dayKeys.forEach((day) => {
    const dayCount = ordersPerDay[day] || 0;
    if (dayCount <= 0) return;

    const queue = buildJointOrderAssignments(model, dayCount);
    queue.forEach(({ item, device }) => {
      const orderDate = pickOrderTimeOnDay(day, model.hourDist);
      orders.push({
        order_id: generateOrderId(orderDate),
        pay_time: format(orderDate, 'yyyy-MM-dd HH:mm:ss'),
        item_name: item,
        device_id: device,
        amount: pickItemAmount(model, item),
      });
    });
  });

  return orders;
}

/**
 * Weighted random selection from a distribution
 */
function weightedRandom<T extends string | number>(dist: Record<T, number>): T {
  if (!dist || Object.keys(dist).length === 0) {
    throw new Error('Distribution is empty');
  }
  const rand = Math.random();
  let cumulative = 0;
  const entries = Object.entries(dist) as [string, number][];
  
  for (const [key, prob] of entries) {
    cumulative += prob;
    if (rand <= cumulative) {
      return (typeof entries[0][0] === 'number' ? Number(key) : key) as T;
    }
  }
  return entries[entries.length - 1][0] as T;
}

function pickItemAmount(model: SimulationModel, item: string): number {
  const priceDist = model.amountDistByItem[item];
  if (priceDist && Object.keys(priceDist).length > 0) {
    return Number(weightedRandom(priceDist));
  }
  return Number((model.avgAmountByItem[item] || 10).toFixed(2));
}

/**
 * Generates virtual orders based on the learned model
 */
export function generateVirtualData(model: SimulationModel, params: SimulationParams): VirtualOrder[] {
  const {
    startDate,
    endDate,
    totalOrders,
    dailyDeviceRevenueMax = 0,
    dailyDeviceWeightMaxDeviation = 0.4,
  } = params;
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw new Error('Invalid date range');
  }

  const durationSeconds = Math.max(0, differenceInSeconds(end, start));
  const dailyDeviceRevenue: Record<string, Record<string, number>> = {};

  const getDayKey = (payTime: string) => payTime.slice(0, 10);
  const getDeviceRevenue = (day: string, device: string) => dailyDeviceRevenue[day]?.[device] ?? 0;
  const addDeviceRevenue = (day: string, device: string, amount: number) => {
    if (!dailyDeviceRevenue[day]) dailyDeviceRevenue[day] = {};
    dailyDeviceRevenue[day][device] = (dailyDeviceRevenue[day][device] ?? 0) + amount;
  };

  const pickOrderTime = () => {
    const hour = Number(weightedRandom(model.hourDist));
    const randomDayOffset = durationSeconds > 0
      ? Math.floor(Math.random() * (durationSeconds / 86400))
      : 0;
    const baseDate = new Date(start.getTime() + randomDayOffset * 86400 * 1000);
    const orderDate = new Date(baseDate);
    orderDate.setHours(hour);
    orderDate.setMinutes(Math.floor(Math.random() * 60));
    orderDate.setSeconds(Math.floor(Math.random() * 60));
    return orderDate;
  };

  const createRandomOrder = (): VirtualOrder => {
    const hour = Number(weightedRandom(model.hourDist));
    const randomDayOffset = durationSeconds > 0
      ? Math.floor(Math.random() * (durationSeconds / 86400))
      : 0;
    const baseDate = new Date(start.getTime() + randomDayOffset * 86400 * 1000);
    const orderDate = new Date(baseDate);
    orderDate.setHours(hour);
    orderDate.setMinutes(Math.floor(Math.random() * 60));
    orderDate.setSeconds(Math.floor(Math.random() * 60));

    let itemDist = model.itemDistByHour[hour];
    if (!itemDist || Object.keys(itemDist).length === 0) {
      const validHours = Object.values(model.itemDistByHour).filter(d => Object.keys(d).length > 0);
      if (validHours.length === 0) throw new Error('No item distribution found');
      itemDist = validHours[0];
    }
    const item = weightedRandom(itemDist);

    let deviceDist = model.deviceDistByItem[item];
    if (!deviceDist || Object.keys(deviceDist).length === 0) {
      const validDevices = Object.values(model.deviceDistByItem).filter(d => Object.keys(d).length > 0);
      if (validDevices.length === 0) throw new Error('No device distribution found');
      deviceDist = validDevices[0];
    }
    const device = weightedRandom(deviceDist);

    return {
      order_id: generateOrderId(orderDate),
      pay_time: format(orderDate, 'yyyy-MM-dd HH:mm:ss'),
      item_name: item,
      device_id: device,
      amount: pickItemAmount(model, item),
    };
  };

  const useJointQuota = dailyDeviceRevenueMax <= 0;
  const useDailyDeviceBalance =
    useJointQuota && (dailyDeviceWeightMaxDeviation ?? 0) > 0;
  const dayKeys = enumerateDayKeys(start, end);
  const assignmentQueue =
    useJointQuota && !useDailyDeviceBalance
      ? buildJointOrderAssignments(model, totalOrders)
      : null;

  const canAcceptOrder = (order: VirtualOrder) => {
    if (dailyDeviceRevenueMax <= 0) return true;
    const day = getDayKey(order.pay_time);
    return getDeviceRevenue(day, order.device_id) + order.amount <= dailyDeviceRevenueMax;
  };

  const virtualOrders: VirtualOrder[] = [];

  if (useDailyDeviceBalance) {
    virtualOrders.push(...generateDailyBalancedOrders(model, totalOrders, dayKeys));
  } else if (assignmentQueue) {
    for (let i = 0; i < totalOrders; i++) {
      const { item, device } = assignmentQueue[i];
      const orderDate = pickOrderTime();
      virtualOrders.push({
        order_id: generateOrderId(orderDate),
        pay_time: format(orderDate, 'yyyy-MM-dd HH:mm:ss'),
        item_name: item,
        device_id: device,
        amount: pickItemAmount(model, item),
      });
    }
  } else {
    for (let i = 0; i < totalOrders; i++) {
      let order: VirtualOrder | null = null;
      for (let retry = 0; retry < 50; retry++) {
        const candidate = createRandomOrder();
        if (canAcceptOrder(candidate)) {
          order = candidate;
          break;
        }
      }
      if (!order) continue;
      virtualOrders.push(order);
      addDeviceRevenue(getDayKey(order.pay_time), order.device_id, order.amount);
    }
  }

  return virtualOrders.sort((a, b) => a.pay_time.localeCompare(b.pay_time));
}

/**
 * Exports data to CSV string
 */
export function exportToCsv(orders: VirtualOrder[]): string {
  return Papa.unparse(orders);
}
