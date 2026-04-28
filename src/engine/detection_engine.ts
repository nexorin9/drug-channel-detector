/**
 * 核心检测引擎 - 三路 JOIN 与断裂识别
 * 实现：(1) 用药品编码将三路数据 JOIN；(2) 识别「目录有双通道 + 库存为零 + 近30天有处方」的断裂组合；(3) 生成 GapRecord[]
 */

import { NationalDrugItem, PharmacyStockItem, PrescriptionItem, GapRecord } from '../shared/types.js';
import { NationalDrugListAdapter } from './adapters/national_drug_list_adapter.js';
import { PharmacyStockAdapter } from './adapters/pharmacy_stock_adapter.js';
import { PrescriptionAdapter } from './adapters/prescription_adapter.js';
import { DrugCodeMapper } from './services/drug_code_mapper.js';

export interface DetectionEngineOptions {
  // 近30天处方的天数阈值
  prescriptionDaysThreshold?: number;
  // 是否启用自动编码映射
  enableAutoMapping?: boolean;
}

export interface DetectionInput {
  // 医保目录文件路径
  drugListFile: string;
  // 药房库存文件路径
  stockFile: string;
  // 处方明细文件路径
  prescriptionFile: string;
}

export interface DetectionOutput {
  // 断裂清单
  gaps: GapRecord[];
  // 检测摘要
  summary: {
    // 医保目录总药品数
    totalDrugs: number;
    // 双通道药品数
    doubleChannelCount: number;
    // 断裂数量
    gapCount: number;
    // 相关处方总数
    totalPrescriptionCount: number;
  };
  // 检测耗时（毫秒）
  duration: number;
}

/**
 * 核心检测引擎类
 */
export class DetectionEngine {
  private options: Required<DetectionEngineOptions>;
  private drugListAdapter: NationalDrugListAdapter;
  private stockAdapter: PharmacyStockAdapter;
  private prescriptionAdapter: PrescriptionAdapter;
  private codeMapper: DrugCodeMapper;

  constructor(options: DetectionEngineOptions = {}) {
    this.options = {
      prescriptionDaysThreshold: options.prescriptionDaysThreshold ?? 30,
      enableAutoMapping: options.enableAutoMapping ?? true,
    };
    this.drugListAdapter = new NationalDrugListAdapter();
    this.stockAdapter = new PharmacyStockAdapter();
    this.prescriptionAdapter = new PrescriptionAdapter();
    this.codeMapper = new DrugCodeMapper({ enableAutoMatch: this.options.enableAutoMapping });
  }

  /**
   * 执行检测
   * @param input 三路数据文件路径
   * @returns GapRecord[] 和检测摘要
   */
  async detect(input: DetectionInput): Promise<DetectionOutput> {
    const startTime = Date.now();

    // 1. 读取三路数据
    const [nationalDrugs, pharmacyStock, prescriptions] = await Promise.all([
      this.drugListAdapter.fromFile(input.drugListFile),
      this.stockAdapter.fromFile(input.stockFile),
      this.prescriptionAdapter.fromFile(input.prescriptionFile),
    ]);

    // 2. 建立药品编码映射
    this.buildCodeMappings(nationalDrugs, pharmacyStock, prescriptions);

    // 3. 获取近30天有处方的药品编码集合
    const recentDrugCodes = this.prescriptionAdapter.getRecentDrugCodes(
      prescriptions,
      this.options.prescriptionDaysThreshold
    );

    // 4. 执行三路 JOIN 并识别断裂
    const gaps = this.identifyGaps(nationalDrugs, pharmacyStock, recentDrugCodes);

    // 5. 按处方数量降序排序
    gaps.sort((a, b) => b.relatedPrescriptionCount - a.relatedPrescriptionCount);

    const duration = Date.now() - startTime;

    return {
      gaps,
      summary: {
        totalDrugs: nationalDrugs.length,
        doubleChannelCount: nationalDrugs.filter(d => d.isDoubleChannel).length,
        gapCount: gaps.length,
        totalPrescriptionCount: prescriptions.length,
      },
      duration,
    };
  }

  /**
   * 从已有数据检测（跳过文件读取）
   */
  detectFromData(
    nationalDrugs: NationalDrugItem[],
    pharmacyStock: PharmacyStockItem[],
    prescriptions: PrescriptionItem[]
  ): DetectionOutput {
    const startTime = Date.now();

    // 建立药品编码映射
    this.buildCodeMappings(nationalDrugs, pharmacyStock, prescriptions);

    // 获取近30天有处方的药品编码集合
    const recentDrugCodes = this.prescriptionAdapter.getRecentDrugCodes(
      prescriptions,
      this.options.prescriptionDaysThreshold
    );

    // 执行三路 JOIN 并识别断裂
    const gaps = this.identifyGaps(nationalDrugs, pharmacyStock, recentDrugCodes);

    // 按处方数量降序排序
    gaps.sort((a, b) => b.relatedPrescriptionCount - a.relatedPrescriptionCount);

    const duration = Date.now() - startTime;

    return {
      gaps,
      summary: {
        totalDrugs: nationalDrugs.length,
        doubleChannelCount: nationalDrugs.filter(d => d.isDoubleChannel).length,
        gapCount: gaps.length,
        totalPrescriptionCount: prescriptions.length,
      },
      duration,
    };
  }

  /**
   * 建立药品编码映射
   */
  private buildCodeMappings(
    nationalDrugs: NationalDrugItem[],
    pharmacyStock: PharmacyStockItem[],
    prescriptions: PrescriptionItem[]
  ): void {
    // 收集所有院内药品（从库存和处方）
    const hospitalDrugs = new Map<string, string>(); // hospitalCode -> drugName

    for (const stock of pharmacyStock) {
      if (!hospitalDrugs.has(stock.hospitalCode) && stock.drugName) {
        hospitalDrugs.set(stock.hospitalCode, stock.drugName);
      }
    }

    for (const prescription of prescriptions) {
      if (!hospitalDrugs.has(prescription.drugCode) && prescription.drugName) {
        hospitalDrugs.set(prescription.drugCode, prescription.drugName);
      }
    }

    // 从医保目录和院内药品数据自动建立映射
    this.codeMapper.buildMappingsFromData(
      nationalDrugs,
      Array.from(hospitalDrugs.entries()).map(([code, name]) => ({
        hospitalCode: code,
        drugName: name,
      }))
    );
  }

  /**
   * 识别断裂组合
   * 断裂规则：「目录有双通道 + 库存为零 + 近30天有处方」
   */
  private identifyGaps(
    nationalDrugs: NationalDrugItem[],
    pharmacyStock: PharmacyStockItem[],
    recentDrugCodes: Set<string>
  ): GapRecord[] {
    const gaps: GapRecord[] = [];
    const processedDrugCodes = new Set<string>();

    // 建立库存索引（按国谈药编码）
    const stockByNationalCode = new Map<string, PharmacyStockItem>();
    for (const stock of pharmacyStock) {
      // 尝试将院内编码映射到国谈药编码
      const mappingResult = this.codeMapper.lookup(stock.hospitalCode);
      const nationalCode = mappingResult.success && mappingResult.nationalCode
        ? mappingResult.nationalCode
        : stock.hospitalCode;

      // 如果已经有库存记录（可能有重复映射），保留库存为零的记录
      const existing = stockByNationalCode.get(nationalCode);
      if (!existing || (existing.quantity > 0 && stock.quantity === 0)) {
        stockByNationalCode.set(nationalCode, stock);
      }
    }

    // 建立处方计数索引（按国谈药编码）
    const prescriptionCountByNationalCode = new Map<string, number>();
    for (const drugCode of recentDrugCodes) {
      const mappingResult = this.codeMapper.lookup(drugCode);
      const nationalCode = mappingResult.success && mappingResult.nationalCode
        ? mappingResult.nationalCode
        : drugCode;

      const current = prescriptionCountByNationalCode.get(nationalCode) ?? 0;
      prescriptionCountByNationalCode.set(nationalCode, current + 1);
    }

    // 遍历医保目录，识别断裂
    for (const drug of nationalDrugs) {
      // 跳过非双通道药品
      if (!drug.isDoubleChannel) {
        continue;
      }

      // 已经处理过
      if (processedDrugCodes.has(drug.drugCode)) {
        continue;
      }

      // 检查库存状态
      const stock = stockByNationalCode.get(drug.drugCode);
      const stockQuantity = stock?.quantity ?? 0;

      // 检查是否有近30天处方
      const prescriptionCount = prescriptionCountByNationalCode.get(drug.drugCode) ?? 0;

      // 识别断裂：「目录有双通道 + 库存为零 + 近30天有处方」
      if (stockQuantity === 0 && prescriptionCount > 0) {
        processedDrugCodes.add(drug.drugCode);

        const gapRecord = this.createGapRecord(
          drug,
          stock ?? null,
          prescriptionCount
        );
        gaps.push(gapRecord);
      }
    }

    return gaps;
  }

  /**
   * 创建断裂记录
   */
  private createGapRecord(
    nationalDrug: NationalDrugItem,
    stock: PharmacyStockItem | null,
    prescriptionCount: number
  ): GapRecord {
    const gapType = 'no_stock';
    const stockStatus = stock ? `库存为零（最后记录：${stock.quantity}）` : '库存中无记录';

    // 生成建议措施
    const suggestions: string[] = [
      '立即联系药房补充该药品库存',
      '如短期无法补充，启动临时采购流程',
      '通知相关科室和医生，避免影响患者用药',
    ];

    return {
      id: this.generateGapId(nationalDrug.drugCode),
      drugCode: nationalDrug.drugCode,
      drugName: nationalDrug.drugName,
      gapType,
      nationalDrug,
      stock: stock ?? undefined,
      relatedPrescriptionCount: prescriptionCount,
      stockStatus,
      detectedAt: new Date().toISOString(),
      suggestion: suggestions.join('；'),
    };
  }

  /**
   * 生成断裂记录唯一ID
   */
  private generateGapId(drugCode: string): string {
    return `gap_${drugCode}_${Date.now()}`;
  }

  /**
   * 获取编码映射器（用于外部查询）
   */
  getCodeMapper(): DrugCodeMapper {
    return this.codeMapper;
  }

  /**
   * 从检测结果获取可打印的告知函数据
   */
  getNoticeData(gaps: GapRecord[]): Array<{
    drugName: string;
    drugCode: string;
    gapDetails: string;
    suggestions: string[];
    detectionDate: string;
    relatedPrescriptionCount: number;
  }> {
    return gaps.map(gap => ({
      drugName: gap.drugName,
      drugCode: gap.drugCode,
      gapDetails: `${gap.drugName}（编码：${gap.drugCode}）${gap.stockStatus}，但近30天内有 ${gap.relatedPrescriptionCount} 条处方记录`,
      suggestions: gap.suggestion?.split('；').filter(s => s) ?? [],
      detectionDate: gap.detectedAt,
      relatedPrescriptionCount: gap.relatedPrescriptionCount,
    }));
  }
}

// 导出默认实例
export default new DetectionEngine();