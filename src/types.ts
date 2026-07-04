export interface RealOrder {
  order_id: string;
  pay_time: string; // Expected format: YYYY-MM-DD HH:mm:ss
  item_name: string;
  device_id: string;
  amount: number;
}

export interface SimulationModel {
  hourDist: Record<number, number>; // hour -> probability
  itemDistByHour: Record<number, Record<string, number>>; // hour -> { item -> probability }
  deviceDistByItem: Record<string, Record<string, number>>; // item -> { device -> probability }
  /** 商品实际价格分布（样本中出现过的价格及概率） */
  amountDistByItem: Record<string, Record<number, number>>;
  avgAmountByItem: Record<string, number>;
}

export interface SimulationParams {
  startDate: string;
  endDate: string;
  totalOrders: number;
  /** 单日单台设备销售额上限，0 表示不限制 */
  dailyDeviceRevenueMax?: number;
  /** 单日设备销售额占比最大允许偏差（百分点），0 表示不约束；默认 0.4 */
  dailyDeviceWeightMaxDeviation?: number;
}

export interface VirtualOrder {
  order_id: string;
  pay_time: string;
  item_name: string;
  device_id: string;
  amount: number;
}
