/**
 * 药品编码映射服务
 * 实现国谈药编码与院内药品编码的映射查找
 * 若编码直接匹配则透传，否则查询映射表返回对应编码
 */

import { NationalDrugItem } from '../../shared/types.js';

export interface DrugCodeMapping {
  // 院内药品编码
  hospitalCode: string;
  // 国谈药/医保目录编码
  nationalCode: string;
  // 映射来源（manual=手动添加, auto=自动匹配, imported=导入）
  source: 'manual' | 'auto' | 'imported';
  // 添加时间
  addedAt: string;
}

export interface DrugCodeMapperOptions {
  // 是否启用自动匹配（通过药品名称相似度）
  enableAutoMatch?: boolean;
  // 自动匹配阈值（0-1，默认为0.8）
  autoMatchThreshold?: number;
}

/**
 * 药品编码映射结果
 */
export interface MappingResult {
  // 是否成功映射
  success: boolean;
  // 映射后的国谈药编码
  nationalCode?: string;
  // 映射方式（direct=直接匹配, mapped=查表映射, auto=自动匹配, failed=映射失败）
  mappingType: 'direct' | 'mapped' | 'auto' | 'failed';
  // 原始编码
  originalCode: string;
  // 药品名称（如果通过名称匹配获取）
  drugName?: string;
  // 错误信息（如果映射失败）
  error?: string;
}

/**
 * 药品编码映射服务
 */
export class DrugCodeMapper {
  private mappings: Map<string, DrugCodeMapping>;
  private reverseMappings: Map<string, string>;
  private options: Required<DrugCodeMapperOptions>;
  private failedLookups: Array<{ code: string; reason: string; timestamp: string }>;

  constructor(options: DrugCodeMapperOptions = {}) {
    this.mappings = new Map();
    this.reverseMappings = new Map();
    this.options = {
      enableAutoMatch: options.enableAutoMatch ?? true,
      autoMatchThreshold: options.autoMatchThreshold ?? 0.8,
    };
    this.failedLookups = [];
  }

  /**
   * 添加单个映射关系
   * @param hospitalCode 院内药品编码
   * @param nationalCode 国谈药/医保目录编码
   * @param source 映射来源
   */
  addMapping(hospitalCode: string, nationalCode: string, source: DrugCodeMapping['source'] = 'manual'): void {
    const mapping: DrugCodeMapping = {
      hospitalCode: hospitalCode.trim(),
      nationalCode: nationalCode.trim(),
      source,
      addedAt: new Date().toISOString(),
    };
    this.mappings.set(hospitalCode.trim(), mapping);
    this.reverseMappings.set(nationalCode.trim(), hospitalCode.trim());
  }

  /**
   * 批量添加映射关系
   * @param mappingList 映射关系数组
   */
  addMappings(mappingList: Array<{ hospitalCode: string; nationalCode: string; source?: DrugCodeMapping['source'] }>): void {
    for (const { hospitalCode, nationalCode, source = 'manual' } of mappingList) {
      this.addMapping(hospitalCode, nationalCode, source);
    }
  }

  /**
   * 从医保目录自动建立映射关系（通过编码规则或名称匹配）
   * @param nationalDrugs 医保目录数据
   * @param hospitalDrugs 院内药品数据（药房库存或处方）
   */
  buildMappingsFromData(
    nationalDrugs: NationalDrugItem[],
    hospitalDrugs: Array<{ hospitalCode: string; drugName: string }>
  ): { mapped: number; autoMatched: number; failed: number } {
    let mapped = 0;
    let autoMatched = 0;
    let failed = 0;

    // 建立名称到国谈药信息的索引
    const nameToNationalDrug = new Map<string, NationalDrugItem>();
    for (const drug of nationalDrugs) {
      const normalizedName = this.normalizeString(drug.drugName);
      nameToNationalDrug.set(normalizedName, drug);
    }

    for (const hospitalDrug of hospitalDrugs) {
      const { hospitalCode, drugName } = hospitalDrug;

      // 如果已经有映射，跳过
      if (this.mappings.has(hospitalCode)) {
        mapped++;
        continue;
      }

      // 尝试直接匹配编码（某些情况下编码体系相同）
      const matchingNational = nationalDrugs.find(d => d.drugCode === hospitalCode);
      if (matchingNational) {
        this.addMapping(hospitalCode, matchingNational.drugCode, 'auto');
        mapped++;
        continue;
      }

      // 尝试通过名称匹配
      if (this.options.enableAutoMatch && drugName) {
        const normalizedHospitalName = this.normalizeString(drugName);
        const nationalDrug = nameToNationalDrug.get(normalizedHospitalName);

        if (nationalDrug) {
          this.addMapping(hospitalCode, nationalDrug.drugCode, 'auto');
          autoMatched++;
          continue;
        }

        // 尝试模糊匹配
        const fuzzyMatch = this.findBestMatch(normalizedHospitalName, Array.from(nameToNationalDrug.keys()));
        if (fuzzyMatch && fuzzyMatch.similarity >= this.options.autoMatchThreshold) {
          const matchedNationalDrug = nameToNationalDrug.get(fuzzyMatch.value)!;
          this.addMapping(hospitalCode, matchedNationalDrug.drugCode, 'auto');
          autoMatched++;
          continue;
        }
      }

      failed++;
    }

    return { mapped, autoMatched, failed };
  }

  /**
   * 查询映射：输入院内编码，返回国谈药编码
   * @param hospitalCode 院内药品编码
   * @returns MappingResult 映射结果
   */
  lookup(hospitalCode: string): MappingResult {
    const code = hospitalCode.trim();

    // 空编码检查
    if (!code) {
      return {
        success: false,
        originalCode: code,
        mappingType: 'failed',
        error: '药品编码不能为空',
      };
    }

    // 1. 尝试查表映射
    const mapping = this.mappings.get(code);
    if (mapping) {
      return {
        success: true,
        nationalCode: mapping.nationalCode,
        mappingType: mapping.source === 'auto' ? 'auto' : 'mapped',
        originalCode: code,
      };
    }

    // 2. 直接透传（编码格式相同的情况）
    // 国谈药编码通常有一定的格式规则，这里做简单验证
    if (this.isValidNationalDrugCode(code)) {
      return {
        success: true,
        nationalCode: code,
        mappingType: 'direct',
        originalCode: code,
      };
    }

    // 3. 映射失败
    this.failedLookups.push({
      code,
      reason: '未找到映射关系且无法直接透传',
      timestamp: new Date().toISOString(),
    });

    return {
      success: false,
      originalCode: code,
      mappingType: 'failed',
      error: `未找到编码 ${code} 的映射关系，且无法直接透传\n提示：请联系管理员添加编码映射，或检查药品编码是否正确。`,
    };
  }

  /**
   * 反向查询：输入国谈药编码，返回院内编码
   * @param nationalCode 国谈药/医保目录编码
   * @returns 院内编码，如果不存在返回 null
   */
  reverseLookup(nationalCode: string): string | null {
    return this.reverseMappings.get(nationalCode.trim()) ?? null;
  }

  /**
   * 批量查询映射
   * @param hospitalCodes 院内药品编码数组
   * @returns MappingResult 数组
   */
  lookupBatch(hospitalCodes: string[]): MappingResult[] {
    return hospitalCodes.map(code => this.lookup(code));
  }

  /**
   * 获取所有映射关系
   */
  getAllMappings(): DrugCodeMapping[] {
    return Array.from(this.mappings.values());
  }

  /**
   * 获取映射统计
   */
  getStats(): {
    totalMappings: number;
    manualMappings: number;
    autoMappings: number;
    importedMappings: number;
  } {
    let manual = 0;
    let auto = 0;
    let imported = 0;

    for (const mapping of this.mappings.values()) {
      switch (mapping.source) {
        case 'manual':
          manual++;
          break;
        case 'auto':
          auto++;
          break;
        case 'imported':
          imported++;
          break;
      }
    }

    return {
      totalMappings: this.mappings.size,
      manualMappings: manual,
      autoMappings: auto,
      importedMappings: imported,
    };
  }

  /**
   * 清除所有映射
   */
  clear(): void {
    this.mappings.clear();
    this.reverseMappings.clear();
  }

  /**
   * 清除失败的映射记录
   */
  clearFailedLookups(): void {
    this.failedLookups = [];
  }

  /**
   * 获取失败的映射查询记录
   */
  getFailedLookups(): Array<{ code: string; reason: string; timestamp: string }> {
    return [...this.failedLookups];
  }

  /**
   * 获取失败映射统计
   */
  getFailedLookupStats(): { count: number; uniqueCodes: string[] } {
    const uniqueCodes = [...new Set(this.failedLookups.map(f => f.code))];
    return {
      count: this.failedLookups.length,
      uniqueCodes,
    };
  }

  /**
   * 删除指定映射
   */
  removeMapping(hospitalCode: string): boolean {
    const mapping = this.mappings.get(hospitalCode);
    if (mapping) {
      this.mappings.delete(hospitalCode);
      this.reverseMappings.delete(mapping.nationalCode);
      return true;
    }
    return false;
  }

  /**
   * 导出映射为 JSON
   */
  exportMappings(): string {
    return JSON.stringify({
      version: '1.0',
      exportedAt: new Date().toISOString(),
      mappings: this.getAllMappings(),
    }, null, 2);
  }

  /**
   * 从 JSON 导入映射
   */
  importMappings(json: string): { imported: number; skipped: number } {
    try {
      const data = JSON.parse(json);
      const mappings = Array.isArray(data) ? data : data.mappings;

      if (!Array.isArray(mappings)) {
        throw new Error('无效的映射数据格式');
      }

      let imported = 0;
      let skipped = 0;

      for (const m of mappings) {
        if (m.hospitalCode && m.nationalCode) {
          this.addMapping(m.hospitalCode, m.nationalCode, m.source || 'imported');
          imported++;
        } else {
          skipped++;
        }
      }

      return { imported, skipped };
    } catch (error) {
      throw new Error(`导入映射失败: ${(error as Error).message}`);
    }
  }

  /**
   * 验证是否为有效的国谈药编码格式
   * 国谈药编码通常为 18 位或符合特定规则
   */
  private isValidNationalDrugCode(code: string): boolean {
    // 去掉连字符后检查
    const normalized = code.replace(/-/g, '');

    // 国谈药编码通常是数字和字母组合，长度在 8-20 位之间
    if (normalized.length < 8 || normalized.length > 20) {
      return false;
    }

    // 必须包含数字和字母
    const hasNumber = /\d/.test(normalized);
    const hasLetter = /[a-zA-Z]/.test(normalized);

    return hasNumber && hasLetter;
  }

  /**
   * 字符串归一化（用于匹配）
   */
  private normalizeString(str: string): string {
    return str
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/[一-龥]/g, '')
      .trim();
  }

  /**
   * 查找最佳匹配
   */
  private findBestMatch(target: string, candidates: string[]): { value: string; similarity: number } | null {
    let bestMatch: { value: string; similarity: number } | null = null;

    for (const candidate of candidates) {
      const similarity = this.calculateSimilarity(target, candidate);
      if (!bestMatch || similarity > bestMatch.similarity) {
        bestMatch = { value: candidate, similarity };
      }
    }

    return bestMatch;
  }

  /**
   * 计算两个字符串的相似度（简单版 Jaccard 相似系数）
   */
  private calculateSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1;
    if (!str1 || !str2) return 0;

    const set1 = new Set(str1.split(''));
    const set2 = new Set(str2.split(''));

    const intersection = new Set([...set1].filter(x => set2.has(x)));
    const union = new Set([...set1, ...set2]);

    return intersection.size / union.size;
  }
}
