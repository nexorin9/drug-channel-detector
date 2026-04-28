/**
 * 医保目录 Excel 读取适配器
 * 实现从 Excel/CSV 读取医保目录（支持国谈药编码、药品名称、限定使用条件、双通道标识列）
 */

import * as XLSX from 'xlsx';
import * as fs from 'fs';
import { NationalDrugItem } from '../../shared/types.js';

/**
 * 医保目录读取错误类
 */
export class NationalDrugListError extends Error {
  code: 'FILE_NOT_FOUND' | 'INVALID_FORMAT' | 'MISSING_COLUMNS' | 'EMPTY_DATA' | 'PARSE_ERROR';
  details?: Record<string, unknown>;

  constructor(
    message: string,
    code: 'FILE_NOT_FOUND' | 'INVALID_FORMAT' | 'MISSING_COLUMNS' | 'EMPTY_DATA' | 'PARSE_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'NationalDrugListError';
    this.code = code;
    this.details = details;
  }
}

export interface NationalDrugListAdapterOptions {
  // 编码列名（默认：药品编码、编码）
  drugCodeColumns?: string[];
  // 名称列名（默认：药品名称、名称）
  drugNameColumns?: string[];
  // 规格列名（默认：规格）
  specificationColumns?: string[];
  // 限定使用条件列名（默认：限定使用条件、条件）
  usageConditionColumns?: string[];
  // 双通道标识列名（默认：双通道、是否双通道）
  doubleChannelColumns?: string[];
  // 医保支付标准列名（默认：医保支付标准、支付标准）
  paymentStandardColumns?: string[];
  // 备注列名（默认：备注）
  remarkColumns?: string[];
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
 * 尝试将值转换为布尔值
 */
function toBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    return lower === '是' || lower === '有' || lower === 'yes' || lower === 'true' || lower === '1' || lower === '√' || lower === '✓';
  }
  return false;
}

/**
 * 尝试将值转换为数字
 */
function toNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'number') return value;
  const str = String(value).trim().replace(/,/g, '');
  const num = parseFloat(str);
  return isNaN(num) ? undefined : num;
}

/**
 * 医保目录适配器类
 */
export class NationalDrugListAdapter {
  private options: Required<NationalDrugListAdapterOptions>;

  constructor(options: NationalDrugListAdapterOptions = {}) {
    this.options = {
      drugCodeColumns: options.drugCodeColumns ?? ['药品编码', '编码', 'drug_code', 'code'],
      drugNameColumns: options.drugNameColumns ?? ['药品名称', '名称', 'drug_name', 'name'],
      specificationColumns: options.specificationColumns ?? ['规格', 'specification', 'spec'],
      usageConditionColumns: options.usageConditionColumns ?? ['限定使用条件', '条件', 'usage_condition', 'condition'],
      doubleChannelColumns: options.doubleChannelColumns ?? ['双通道', '是否双通道', 'double_channel', 'is_double_channel'],
      paymentStandardColumns: options.paymentStandardColumns ?? ['医保支付标准', '支付标准', 'payment_standard', 'price'],
      remarkColumns: options.remarkColumns ?? ['备注', 'remark', 'note'],
    };
  }

  /**
   * 从文件路径读取医保目录
   * @param filePath Excel 或 CSV 文件路径
   * @returns NationalDrugItem[] 医保目录项数组
   */
  async fromFile(filePath: string): Promise<NationalDrugItem[]> {
    try {
      // 检查文件是否存在
      if (!fs.existsSync(filePath)) {
        throw new NationalDrugListError(
          `医保目录文件不存在: ${filePath}`,
          'FILE_NOT_FOUND'
        );
      }

      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];

      if (!sheetName) {
        throw new NationalDrugListError(
          'Excel 文件中没有工作表',
          'INVALID_FORMAT'
        );
      }

      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];

      if (data.length < 2) {
        throw new NationalDrugListError(
          '文件数据不足，至少需要表头和一行数据',
          'EMPTY_DATA',
          { rowCount: data.length }
        );
      }

      const headers = data[0].map(h => String(h).trim());

      // 过滤掉完全空的数据行
      const nonEmptyRows = data.slice(1).filter(row =>
        row.some(cell => cell !== null && cell !== undefined && cell !== '')
      );

      if (nonEmptyRows.length === 0) {
        throw new NationalDrugListError(
          '文件中没有有效数据行（所有行数据均为空）',
          'EMPTY_DATA',
          { totalRows: data.length - 1 }
        );
      }

      return this.parseData(headers, nonEmptyRows);
    } catch (error) {
      if (error instanceof NationalDrugListError) {
        throw error;
      }
      if (error instanceof Error && error.message.includes('ENOENT')) {
        throw new NationalDrugListError(
          `医保目录文件不存在: ${filePath}`,
          'FILE_NOT_FOUND'
        );
      }
      throw new NationalDrugListError(
        `读取医保目录文件失败: ${(error as Error).message}`,
        'PARSE_ERROR',
        { originalError: (error as Error).message }
      );
    }
  }

  /**
   * 从 Buffer 读取医保目录（用于 API 上传）
   * @param buffer 文件 Buffer
   * @returns NationalDrugItem[] 医保目录项数组
   */
  async fromBuffer(buffer: Buffer): Promise<NationalDrugItem[]> {
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];

      if (!sheetName) {
        throw new NationalDrugListError(
          'Excel 文件中没有工作表',
          'INVALID_FORMAT'
        );
      }

      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];

      if (data.length < 2) {
        throw new NationalDrugListError(
          '文件数据不足，至少需要表头和一行数据',
          'EMPTY_DATA',
          { rowCount: data.length }
        );
      }

      const headers = data[0].map(h => String(h).trim());

      // 过滤掉完全空的数据行
      const nonEmptyRows = data.slice(1).filter(row =>
        row.some(cell => cell !== null && cell !== undefined && cell !== '')
      );

      if (nonEmptyRows.length === 0) {
        throw new NationalDrugListError(
          '文件中没有有效数据行（所有行数据均为空）',
          'EMPTY_DATA',
          { totalRows: data.length - 1 }
        );
      }

      return this.parseData(headers, nonEmptyRows);
    } catch (error) {
      if (error instanceof NationalDrugListError) {
        throw error;
      }
      throw new NationalDrugListError(
        `解析医保目录文件失败: ${(error as Error).message}`,
        'PARSE_ERROR',
        { originalError: (error as Error).message }
      );
    }
  }

  /**
   * 解析数据行
   */
  private parseData(headers: string[], rows: unknown[][]): NationalDrugItem[] {
    // 找到各列的索引
    const drugCodeCol = findColumn(headers, this.options.drugCodeColumns);
    const drugNameCol = findColumn(headers, this.options.drugNameColumns);
    const specificationCol = findColumn(headers, this.options.specificationColumns);
    const usageConditionCol = findColumn(headers, this.options.usageConditionColumns);
    const doubleChannelCol = findColumn(headers, this.options.doubleChannelColumns);
    const paymentStandardCol = findColumn(headers, this.options.paymentStandardColumns);
    const remarkCol = findColumn(headers, this.options.remarkColumns);

    if (!drugCodeCol || !drugNameCol) {
      const missingColumns: string[] = [];
      if (!drugCodeCol) missingColumns.push('药品编码（也可用：编码、drug_code、code）');
      if (!drugNameCol) missingColumns.push('药品名称（也可用：名称、drug_name、name）');

      throw new NationalDrugListError(
        `未找到必需列：${missingColumns.join('、')}。\n已找到的列：${headers.join(', ')}\n\n提示：请确保 Excel/CSV 文件的第一行是表头行，且包含上述必需列。`,
        'MISSING_COLUMNS',
        { missingColumns, foundColumns: headers }
      );
    }

    const drugCodeIdx = headers.indexOf(drugCodeCol);
    const drugNameIdx = headers.indexOf(drugNameCol);
    const specificationIdx = specificationCol ? headers.indexOf(specificationCol) : -1;
    const usageConditionIdx = usageConditionCol ? headers.indexOf(usageConditionCol) : -1;
    const doubleChannelIdx = doubleChannelCol ? headers.indexOf(doubleChannelCol) : -1;
    const paymentStandardIdx = paymentStandardCol ? headers.indexOf(paymentStandardCol) : -1;
    const remarkIdx = remarkCol ? headers.indexOf(remarkCol) : -1;

    const items: NationalDrugItem[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const drugCode = row[drugCodeIdx];
      const drugName = row[drugNameIdx];

      // 跳过空行或无效行
      if (!drugCode || !drugName) continue;

      const item: NationalDrugItem = {
        drugCode: String(drugCode).trim(),
        drugName: String(drugName).trim(),
        isDoubleChannel: doubleChannelIdx >= 0 ? toBoolean(row[doubleChannelIdx]) : false,
      };

      if (specificationIdx >= 0 && row[specificationIdx]) {
        item.specification = String(row[specificationIdx]).trim();
      }

      if (usageConditionIdx >= 0 && row[usageConditionIdx]) {
        item.usageCondition = String(row[usageConditionIdx]).trim();
      }

      if (doubleChannelIdx >= 0 && row[doubleChannelIdx]) {
        item.isDoubleChannel = toBoolean(row[doubleChannelIdx]);
      } else if (doubleChannelIdx < 0) {
        item.isDoubleChannel = false;
      }

      if (paymentStandardIdx >= 0) {
        const price = toNumber(row[paymentStandardIdx]);
        if (price !== undefined) {
          item.paymentStandard = price;
        }
      }

      if (remarkIdx >= 0 && row[remarkIdx]) {
        item.remark = String(row[remarkIdx]).trim();
      }

      items.push(item);
    }

    return items;
  }

  /**
   * 获取双通道药品统计
   */
  getStats(items: NationalDrugItem[]): {
    total: number;
    doubleChannel: number;
    singleChannel: number;
  } {
    const total = items.length;
    const doubleChannel = items.filter(item => item.isDoubleChannel).length;
    return {
      total,
      doubleChannel,
      singleChannel: total - doubleChannel,
    };
  }
}

// 导出默认实例
export default new NationalDrugListAdapter();
