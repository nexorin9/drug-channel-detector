/**
 * 共享类型定义 - 国谈药双通道保障联动检测器
 */

// 医保目录项（来自 Excel）
export interface NationalDrugItem {
  // 药品编码（国谈药编码）
  drugCode: string;
  // 药品名称
  drugName: string;
  // 规格
  specification?: string;
  // 限定使用条件
  usageCondition?: string;
  // 是否双通道药品（是/否）
  isDoubleChannel: boolean;
  // 医保支付标准
  paymentStandard?: number;
  // 备注
  remark?: string;
}

// 药房库存项（来自 CSV）
export interface PharmacyStockItem {
  // 院内药品编码
  hospitalCode: string;
  // 药品名称
  drugName: string;
  // 库存数量
  quantity: number;
  // 有效期
  expiryDate?: string;
  // 单位
  unit?: string;
  // 批准文号
  approvalNumber?: string;
}

// 处方明细项（来自 JSON/CSV）
export interface PrescriptionItem {
  // 处方ID
  prescriptionId: string;
  // 科室
  department?: string;
  // 医生
  doctor?: string;
  // 药品编码（院内编码）
  drugCode: string;
  // 药品名称
  drugName?: string;
  // 用法用量
  usage?: string;
  // 诊断
  diagnosis?: string;
  // 开方时间
  prescriptionTime: string;
  // 患者ID
  patientId?: string;
}

// 断裂记录（核心输出）
export interface GapRecord {
  // 唯一标识
  id: string;
  // 药品编码
  drugCode: string;
  // 药品名称
  drugName: string;
  // 断裂类型
  gapType: 'no_stock' | 'expired' | 'mapping_failed';
  // 医保目录信息
  nationalDrug?: NationalDrugItem;
  // 库存信息
  stock?: PharmacyStockItem;
  // 相关处方数（近30天）
  relatedPrescriptionCount: number;
  // 库存状态描述
  stockStatus: string;
  // 发现时间
  detectedAt: string;
  // 建议措施
  suggestion?: string;
}

// 检测结果
export interface DetectionResult {
  // 检测ID
  id: string;
  // 检测时间
  detectedAt: string;
  // 总药品数（医保目录）
  totalDrugs: number;
  // 双通道药品数
  doubleChannelCount: number;
  // 断裂数量
  gapCount: number;
  // 相关处方总数
  totalPrescriptionCount: number;
  // 断裂清单
  gaps: GapRecord[];
  // 检测耗时（毫秒）
  duration?: number;
}

// 告知函模板
export interface NoticeTemplate {
  // 模板ID
  id: string;
  // 模板名称
  name: string;
  // 模板内容（HTML）
  content: string;
  // 占位符列表
  placeholders: string[];
}

// 告知函数据
export interface NoticeData {
  // 药品名称
  drugName: string;
  // 药品编码
  drugCode: string;
  // 断裂详情
  gapDetails: string;
  // 建议措施
  suggestions: string[];
  // 检测日期
  detectionDate: string;
  // 相关处方数
  relatedPrescriptionCount: number;
}

// 告知函输出
export interface NoticeOutput {
  // HTML格式
  html: string;
  // 纯文本格式
  plainText: string;
  // 生成时间
  generatedAt: string;
}

// 检测请求
export interface DetectRequest {
  drugListFile: string;
  stockFile: string;
  prescriptionFile: string;
}

// 检测摘要
export interface DetectionSummary {
  totalDrugs: number;
  gapCount: number;
  prescriptionCount: number;
  doubleChannelCount: number;
}

// 检测历史记录
export interface DetectionHistoryRecord {
  id: string;
  detectedAt: string;
  summary: DetectionSummary;
  gaps: GapRecord[];
}