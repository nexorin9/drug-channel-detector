/**
 * 药房库存 CSV 读取适配器
 * 实现从 CSV 读取药房库存台账（支持药品编码、库存数量、有效期、药品名称）
 */

import * as fs from 'fs';
import { PharmacyStockItem } from '../../shared/types.js';

/**
 * 药房库存读取错误类
 */
export class PharmacyStockError extends Error {
  code: 'FILE_NOT_FOUND' | 'INVALID_FORMAT' | 'MISSING_COLUMNS' | 'EMPTY_DATA' | 'PARSE_ERROR';
  details?: Record<string, unknown>;

  constructor(
    message: string,
    code: 'FILE_NOT_FOUND' | 'INVALID_FORMAT' | 'MISSING_COLUMNS' | 'EMPTY_DATA' | 'PARSE_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'PharmacyStockError';
    this.code = code;
    this.details = details;
  }
}

export interface PharmacyStockAdapterOptions {
  // 院内编码列名（默认：院内药品编码、院内编码、药品编码、编码）
  hospitalCodeColumns?: string[];
  // 药品名称列名（默认：药品名称、名称）
  drugNameColumns?: string[];
  // 库存数量列名（默认：库存数量、库存、quantity）
  quantityColumns?: string[];
  // 有效期列名（默认：有效期、expire_date、expDate）
  expiryDateColumns?: string[];
  // 单位列名（默认：单位、unit）
  unitColumns?: string[];
  // 批准文号列名（默认：批准文号、approval_number）
  approvalNumberColumns?: string[];
}

/**
 * 查找匹配列名的工具函数
 */
function findColumn(headers: string[], possibleNames: string[]): string | null {
  for (const name of possibleNames) {
    const found = headers.find(h => h.trim() === name || h.trim().toLowerCase() === name.toLowerCase());
    if (found) return found;
  }
  return null;
}

/**
 * 尝试将值转换为数字
 */
function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value === null || value === undefined || value === '') return 0;
  const str = String(value).trim().replace(/,/g, '');
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

/**
 * 药房库存适配器类
 */
export class PharmacyStockAdapter {
  private options: Required<PharmacyStockAdapterOptions>;

  constructor(options: PharmacyStockAdapterOptions = {}) {
    this.options = {
      hospitalCodeColumns: options.hospitalCodeColumns ?? ['院内药品编码', '院内编码', '药品编码', '编码', 'hospital_code', 'code'],
      drugNameColumns: options.drugNameColumns ?? ['药品名称', '名称', 'drug_name', 'name'],
      quantityColumns: options.quantityColumns ?? ['库存数量', '库存', 'quantity', 'qty', 'stock'],
      expiryDateColumns: options.expiryDateColumns ?? ['有效期', 'expire_date', 'expDate', 'expiry'],
      unitColumns: options.unitColumns ?? ['单位', 'unit'],
      approvalNumberColumns: options.approvalNumberColumns ?? ['批准文号', 'approval_number', 'approvalNo'],
    };
  }

  /**
   * 从文件路径读取药房库存
   * @param filePath CSV 文件路径
   * @returns PharmacyStockItem[] 药房库存项数组
   */
  async fromFile(filePath: string): Promise<PharmacyStockItem[]> {
    return new Promise((resolve, reject) => {
      try {
        // 检查文件是否存在
        if (!fs.existsSync(filePath)) {
          throw new PharmacyStockError(
            `药房库存文件不存在: ${filePath}`,
            'FILE_NOT_FOUND'
          );
        }

        const content = fs.readFileSync(filePath, 'utf-8');
        const items = this.parseCSV(content);
        resolve(items);
      } catch (error) {
        if (error instanceof PharmacyStockError) {
          reject(error);
          return;
        }
        if (error instanceof Error && error.message.includes('ENOENT')) {
          reject(new PharmacyStockError(
            `药房库存文件不存在: ${filePath}`,
            'FILE_NOT_FOUND'
          ));
          return;
        }
        reject(new PharmacyStockError(
          `读取药房库存文件失败: ${(error as Error).message}`,
          'PARSE_ERROR',
          { originalError: (error as Error).message }
        ));
      }
    });
  }

  /**
   * 从 Buffer 读取药房库存（用于 API 上传）
   * @param buffer 文件 Buffer
   * @returns PharmacyStockItem[] 药房库存项数组
   */
  async fromBuffer(buffer: Buffer): Promise<PharmacyStockItem[]> {
    const content = buffer.toString('utf-8');
    return this.parseCSV(content);
  }

  /**
   * 解析 CSV 内容
   */
  private parseCSV(content: string): PharmacyStockItem[] {
    const lines = content.trim().split('\n');

    if (lines.length < 2) {
      throw new PharmacyStockError(
        '文件数据不足，至少需要表头和一行数据',
        'EMPTY_DATA',
        { rowCount: lines.length }
      );
    }

    // 解析表头
    const headers = this.parseCSVLine(lines[0]).map(h => h.trim());

    // 过滤掉完全空的数据行
    const nonEmptyLines = lines.slice(1).filter(line => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      const values = this.parseCSVLine(trimmed);
      return values.some(v => v && v.trim());
    });

    if (nonEmptyLines.length === 0) {
      throw new PharmacyStockError(
        '文件中没有有效数据行（所有行数据均为空）',
        'EMPTY_DATA',
        { totalRows: lines.length - 1 }
      );
    }

    // 找到各列的索引
    const hospitalCodeCol = findColumn(headers, this.options.hospitalCodeColumns);
    const drugNameCol = findColumn(headers, this.options.drugNameColumns);
    const quantityCol = findColumn(headers, this.options.quantityColumns);
    const expiryDateCol = findColumn(headers, this.options.expiryDateColumns);
    const unitCol = findColumn(headers, this.options.unitColumns);
    const approvalNumberCol = findColumn(headers, this.options.approvalNumberColumns);

    if (!hospitalCodeCol || !drugNameCol) {
      const missingColumns: string[] = [];
      if (!hospitalCodeCol) missingColumns.push('院内药品编码（也可用：院内编码、药品编码、编码、hospital_code、code）');
      if (!drugNameCol) missingColumns.push('药品名称（也可用：名称、drug_name、name）');

      throw new PharmacyStockError(
        `未找到必需列：${missingColumns.join('、')}。\n已找到的列：${headers.join(', ')}\n\n提示：请确保 CSV 文件的第一行是表头行，且包含上述必需列。`,
        'MISSING_COLUMNS',
        { missingColumns, foundColumns: headers }
      );
    }

    const hospitalCodeIdx = headers.indexOf(hospitalCodeCol);
    const drugNameIdx = headers.indexOf(drugNameCol);
    const quantityIdx = quantityCol ? headers.indexOf(quantityCol) : -1;
    const expiryDateIdx = expiryDateCol ? headers.indexOf(expiryDateCol) : -1;
    const unitIdx = unitCol ? headers.indexOf(unitCol) : -1;
    const approvalNumberIdx = approvalNumberCol ? headers.indexOf(approvalNumberCol) : -1;

    const items: PharmacyStockItem[] = [];

    for (const line of nonEmptyLines) {
      const trimmedLine = line.trim();
      if (!trimmedLine) continue;

      const values = this.parseCSVLine(trimmedLine);
      const hospitalCode = values[hospitalCodeIdx];
      const drugName = values[drugNameIdx];

      // 跳过空行或无效行
      if (!hospitalCode || !drugName) continue;

      const item: PharmacyStockItem = {
        hospitalCode: hospitalCode.trim(),
        drugName: drugName.trim(),
        quantity: quantityIdx >= 0 ? toNumber(values[quantityIdx]) : 0,
      };

      if (expiryDateIdx >= 0 && values[expiryDateIdx]) {
        item.expiryDate = values[expiryDateIdx].trim();
      }

      if (unitIdx >= 0 && values[unitIdx]) {
        item.unit = values[unitIdx].trim();
      }

      if (approvalNumberIdx >= 0 && values[approvalNumberIdx]) {
        item.approvalNumber = values[approvalNumberIdx].trim();
      }

      items.push(item);
    }

    return items;
  }

  /**
   * 解析单行 CSV（处理引号包裹的字段）
   */
  private parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          // 转义的引号
          current += '"';
          i++;
        } else {
          // 开始或结束引号
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current);

    return result;
  }

  /**
   * 获取库存统计
   */
  getStats(items: PharmacyStockItem[]): {
    total: number;
    zeroStock: number;
    expired: number;
    valid: number;
  } {
    const total = items.length;
    const zeroStock = items.filter(item => item.quantity === 0).length;
    const now = new Date();

    const expired = items.filter(item => {
      if (!item.expiryDate) return false;
      const expiry = new Date(item.expiryDate);
      return expiry < now;
    }).length;

    return {
      total,
      zeroStock,
      expired,
      valid: total - expired,
    };
  }

  /**
   * 获取零库存药品列表
   */
  getZeroStockItems(items: PharmacyStockItem[]): PharmacyStockItem[] {
    return items.filter(item => item.quantity === 0);
  }

  /**
   * 查找近效期药品（30天内到期）
   */
  getNearExpiryItems(items: PharmacyStockItem[], days: number = 30): PharmacyStockItem[] {
    const now = new Date();
    const threshold = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    return items.filter(item => {
      if (!item.expiryDate) return false;
      const expiry = new Date(item.expiryDate);
      return expiry >= now && expiry <= threshold;
    });
  }
}

// 导出默认实例
export default new PharmacyStockAdapter();
