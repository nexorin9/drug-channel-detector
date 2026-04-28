/**
 * 处方明细 JSON/CSV 读取适配器
 * 实现从 JSON/CSV 读取处方明细（支持处方ID、科室、医生、药品编码、用法用量、诊断、开方时间）
 */

import * as fs from 'fs';
import { PrescriptionItem } from '../../shared/types.js';

/**
 * 处方明细读取错误类
 */
export class PrescriptionError extends Error {
  code: 'FILE_NOT_FOUND' | 'INVALID_FORMAT' | 'MISSING_COLUMNS' | 'EMPTY_DATA' | 'PARSE_ERROR';
  details?: Record<string, unknown>;

  constructor(
    message: string,
    code: 'FILE_NOT_FOUND' | 'INVALID_FORMAT' | 'MISSING_COLUMNS' | 'EMPTY_DATA' | 'PARSE_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'PrescriptionError';
    this.code = code;
    this.details = details;
  }
}

export interface PrescriptionAdapterOptions {
  // 处方ID列名（默认：处方ID、prescription_id、prescriptionId）
  prescriptionIdColumns?: string[];
  // 科室列名（默认：科室、department）
  departmentColumns?: string[];
  // 医生列名（默认：医生、doctor）
  doctorColumns?: string[];
  // 药品编码列名（默认：药品编码、drug_code、drugCode）
  drugCodeColumns?: string[];
  // 药品名称列名（默认：药品名称、drug_name、drugName）
  drugNameColumns?: string[];
  // 用法用量列名（默认：用法用量、usage、dosage）
  usageColumns?: string[];
  // 诊断列名（默认：诊断、diagnosis）
  diagnosisColumns?: string[];
  // 开方时间列名（默认：开方时间、prescription_time、prescriptionTime）
  prescriptionTimeColumns?: string[];
  // 患者ID列名（默认：患者ID、patient_id、patientId）
  patientIdColumns?: string[];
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
 * 处方明细适配器类
 */
export class PrescriptionAdapter {
  private options: Required<PrescriptionAdapterOptions>;

  constructor(options: PrescriptionAdapterOptions = {}) {
    this.options = {
      prescriptionIdColumns: options.prescriptionIdColumns ?? ['处方ID', 'prescription_id', 'prescriptionId', 'id'],
      departmentColumns: options.departmentColumns ?? ['科室', 'department', 'dept'],
      doctorColumns: options.doctorColumns ?? ['医生', 'doctor', 'physician'],
      drugCodeColumns: options.drugCodeColumns ?? ['药品编码', 'drug_code', 'drugCode', 'code'],
      drugNameColumns: options.drugNameColumns ?? ['药品名称', 'drug_name', 'drugName', 'name'],
      usageColumns: options.usageColumns ?? ['用法用量', 'usage', 'dosage', 'frequency'],
      diagnosisColumns: options.diagnosisColumns ?? ['诊断', 'diagnosis', 'diag'],
      prescriptionTimeColumns: options.prescriptionTimeColumns ?? ['开方时间', 'prescription_time', 'prescriptionTime', 'time', 'date'],
      patientIdColumns: options.patientIdColumns ?? ['患者ID', 'patient_id', 'patientId', 'patient'],
    };
  }

  /**
   * 从文件路径读取处方明细
   * @param filePath JSON 或 CSV 文件路径
   * @returns PrescriptionItem[] 处方明细项数组
   */
  async fromFile(filePath: string): Promise<PrescriptionItem[]> {
    return new Promise((resolve, reject) => {
      try {
        // 检查文件是否存在
        if (!fs.existsSync(filePath)) {
          throw new PrescriptionError(
            `处方明细文件不存在: ${filePath}`,
            'FILE_NOT_FOUND'
          );
        }

        const content = fs.readFileSync(filePath, 'utf-8');
        const ext = filePath.toLowerCase().endsWith('.json') ? 'json' : 'csv';
        const items = ext === 'json' ? this.parseJSON(content) : this.parseCSV(content);
        resolve(items);
      } catch (error) {
        if (error instanceof PrescriptionError) {
          reject(error);
          return;
        }
        if (error instanceof Error && error.message.includes('ENOENT')) {
          reject(new PrescriptionError(
            `处方明细文件不存在: ${filePath}`,
            'FILE_NOT_FOUND'
          ));
          return;
        }
        reject(new PrescriptionError(
          `读取处方明细文件失败: ${(error as Error).message}`,
          'PARSE_ERROR',
          { originalError: (error as Error).message }
        ));
      }
    });
  }

  /**
   * 从 Buffer 读取处方明细（用于 API 上传）
   * @param buffer 文件 Buffer
   * @param fileName 文件名（用于判断类型）
   * @returns PrescriptionItem[] 处方明细项数组
   */
  async fromBuffer(buffer: Buffer, fileName?: string): Promise<PrescriptionItem[]> {
    const content = buffer.toString('utf-8');
    const ext = fileName?.toLowerCase().endsWith('.json') ? 'json' : 'csv';
    return ext === 'json' ? this.parseJSON(content) : this.parseCSV(content);
  }

  /**
   * 解析 JSON 内容
   */
  private parseJSON(content: string): PrescriptionItem[] {
    let data: unknown;
    try {
      data = JSON.parse(content);
    } catch (error) {
      throw new PrescriptionError(
        `JSON 格式错误，无法解析: ${(error as Error).message}`,
        'INVALID_FORMAT',
        { originalError: (error as Error).message }
      );
    }

    if (!Array.isArray(data)) {
      throw new PrescriptionError(
        'JSON 文件内容必须是数组格式，例如: [{"处方ID": "RX001", "药品编码": "H001", ...}]',
        'INVALID_FORMAT'
      );
    }

    if (data.length === 0) {
      throw new PrescriptionError(
        'JSON 数组为空，请提供有效的处方数据',
        'EMPTY_DATA'
      );
    }

    const items: PrescriptionItem[] = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (typeof row !== 'object' || row === null) {
        continue; // 跳过非对象项
      }
      const item = this.extractItem(row as Record<string, unknown>);
      if (item) {
        items.push(item);
      }
    }

    if (items.length === 0) {
      throw new PrescriptionError(
        'JSON 数组中没有有效的处方数据（所有条目都缺少必需的处方ID或药品编码）',
        'EMPTY_DATA',
        { totalEntries: data.length }
      );
    }

    return items;
  }

  /**
   * 解析 CSV 内容
   */
  private parseCSV(content: string): PrescriptionItem[] {
    const lines = content.trim().split('\n');

    if (lines.length < 2) {
      throw new PrescriptionError(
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
      throw new PrescriptionError(
        '文件中没有有效数据行（所有行数据均为空）',
        'EMPTY_DATA',
        { totalRows: lines.length - 1 }
      );
    }

    // 找到各列的索引
    const prescriptionIdCol = findColumn(headers, this.options.prescriptionIdColumns);
    const departmentCol = findColumn(headers, this.options.departmentColumns);
    const doctorCol = findColumn(headers, this.options.doctorColumns);
    const drugCodeCol = findColumn(headers, this.options.drugCodeColumns);
    const drugNameCol = findColumn(headers, this.options.drugNameColumns);
    const usageCol = findColumn(headers, this.options.usageColumns);
    const diagnosisCol = findColumn(headers, this.options.diagnosisColumns);
    const prescriptionTimeCol = findColumn(headers, this.options.prescriptionTimeColumns);
    const patientIdCol = findColumn(headers, this.options.patientIdColumns);

    if (!prescriptionIdCol || !drugCodeCol) {
      const missingColumns: string[] = [];
      if (!prescriptionIdCol) missingColumns.push('处方ID（也可用：prescription_id、prescriptionId、id）');
      if (!drugCodeCol) missingColumns.push('药品编码（也可用：drug_code、drugCode、code）');

      throw new PrescriptionError(
        `未找到必需列：${missingColumns.join('、')}。\n已找到的列：${headers.join(', ')}\n\n提示：请确保 CSV 文件的第一行是表头行，且包含上述必需列。`,
        'MISSING_COLUMNS',
        { missingColumns, foundColumns: headers }
      );
    }

    const prescriptionIdIdx = headers.indexOf(prescriptionIdCol);
    const departmentIdx = departmentCol ? headers.indexOf(departmentCol) : -1;
    const doctorIdx = doctorCol ? headers.indexOf(doctorCol) : -1;
    const drugCodeIdx = headers.indexOf(drugCodeCol);
    const drugNameIdx = drugNameCol ? headers.indexOf(drugNameCol) : -1;
    const usageIdx = usageCol ? headers.indexOf(usageCol) : -1;
    const diagnosisIdx = diagnosisCol ? headers.indexOf(diagnosisCol) : -1;
    const prescriptionTimeIdx = prescriptionTimeCol ? headers.indexOf(prescriptionTimeCol) : -1;
    const patientIdIdx = patientIdCol ? headers.indexOf(patientIdCol) : -1;

    const items: PrescriptionItem[] = [];

    for (const line of nonEmptyLines) {
      const trimmedLine = line.trim();
      if (!trimmedLine) continue;

      const values = this.parseCSVLine(trimmedLine);
      const prescriptionId = values[prescriptionIdIdx];
      const drugCode = values[drugCodeIdx];

      // 跳过空行或无效行
      if (!prescriptionId || !drugCode) continue;

      const item: PrescriptionItem = {
        prescriptionId: prescriptionId.trim(),
        drugCode: drugCode.trim(),
        prescriptionTime: prescriptionTimeIdx >= 0 ? values[prescriptionTimeIdx].trim() : new Date().toISOString(),
      };

      if (departmentIdx >= 0 && values[departmentIdx]) {
        item.department = values[departmentIdx].trim();
      }

      if (doctorIdx >= 0 && values[doctorIdx]) {
        item.doctor = values[doctorIdx].trim();
      }

      if (drugNameIdx >= 0 && values[drugNameIdx]) {
        item.drugName = values[drugNameIdx].trim();
      }

      if (usageIdx >= 0 && values[usageIdx]) {
        item.usage = values[usageIdx].trim();
      }

      if (diagnosisIdx >= 0 && values[diagnosisIdx]) {
        item.diagnosis = values[diagnosisIdx].trim();
      }

      if (patientIdIdx >= 0 && values[patientIdIdx]) {
        item.patientId = values[patientIdIdx].trim();
      }

      items.push(item);
    }

    return items;
  }

  /**
   * 从对象提取处方明细项
   */
  private extractItem(row: Record<string, unknown>): PrescriptionItem | null {
    // 尝试多种可能的列名
    const prescriptionId = this.findValue(row, this.options.prescriptionIdColumns);
    const drugCode = this.findValue(row, this.options.drugCodeColumns);

    if (!prescriptionId || !drugCode) {
      return null;
    }

    const item: PrescriptionItem = {
      prescriptionId: String(prescriptionId).trim(),
      drugCode: String(drugCode).trim(),
      prescriptionTime: String(this.findValue(row, this.options.prescriptionTimeColumns) ?? new Date().toISOString()),
    };

    const department = this.findValue(row, this.options.departmentColumns);
    if (department) {
      item.department = String(department).trim();
    }

    const doctor = this.findValue(row, this.options.doctorColumns);
    if (doctor) {
      item.doctor = String(doctor).trim();
    }

    const drugName = this.findValue(row, this.options.drugNameColumns);
    if (drugName) {
      item.drugName = String(drugName).trim();
    }

    const usage = this.findValue(row, this.options.usageColumns);
    if (usage) {
      item.usage = String(usage).trim();
    }

    const diagnosis = this.findValue(row, this.options.diagnosisColumns);
    if (diagnosis) {
      item.diagnosis = String(diagnosis).trim();
    }

    const patientId = this.findValue(row, this.options.patientIdColumns);
    if (patientId) {
      item.patientId = String(patientId).trim();
    }

    return item;
  }

  /**
   * 从对象中查找匹配的值
   */
  private findValue(obj: Record<string, unknown>, possibleNames: string[]): unknown {
    for (const name of possibleNames) {
      if (obj[name] !== undefined && obj[name] !== null && obj[name] !== '') {
        return obj[name];
      }
      // 尝试大小写不敏感匹配
      const lowerName = name.toLowerCase();
      for (const key of Object.keys(obj)) {
        if (key.toLowerCase() === lowerName && obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
          return obj[key];
        }
      }
    }
    return null;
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
   * 获取处方统计
   */
  getStats(items: PrescriptionItem[]): {
    total: number;
    departmentCount: number;
    doctorCount: number;
    drugCount: number;
    dateRange: { earliest: string; latest: string } | null;
  } {
    const departments = new Set<string>();
    const doctors = new Set<string>();
    const drugs = new Set<string>();
    let earliest: Date | null = null;
    let latest: Date | null = null;

    for (const item of items) {
      if (item.department) departments.add(item.department);
      if (item.doctor) doctors.add(item.doctor);
      if (item.drugCode) drugs.add(item.drugCode);

      const prescriptionDate = new Date(item.prescriptionTime);
      if (!isNaN(prescriptionDate.getTime())) {
        if (!earliest || prescriptionDate < earliest) earliest = prescriptionDate;
        if (!latest || prescriptionDate > latest) latest = prescriptionDate;
      }
    }

    return {
      total: items.length,
      departmentCount: departments.size,
      doctorCount: doctors.size,
      drugCount: drugs.size,
      dateRange: earliest && latest
        ? { earliest: earliest.toISOString(), latest: latest.toISOString() }
        : null,
    };
  }

  /**
   * 按药品编码分组统计处方数量
   */
  getPrescriptionCountByDrug(items: PrescriptionItem[]): Map<string, number> {
    const countMap = new Map<string, number>();

    for (const item of items) {
      const current = countMap.get(item.drugCode) ?? 0;
      countMap.set(item.drugCode, current + 1);
    }

    return countMap;
  }

  /**
   * 筛选指定时间范围内的处方
   */
  filterByDateRange(items: PrescriptionItem[], startDate: Date, endDate: Date): PrescriptionItem[] {
    return items.filter(item => {
      const prescriptionDate = new Date(item.prescriptionTime);
      return prescriptionDate >= startDate && prescriptionDate <= endDate;
    });
  }

  /**
   * 获取近30天有处方的药品编码列表
   */
  getRecentDrugCodes(items: PrescriptionItem[], days: number = 30): Set<string> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const recentCodes = new Set<string>();

    for (const item of items) {
      const prescriptionDate = new Date(item.prescriptionTime);
      if (prescriptionDate >= cutoff) {
        recentCodes.add(item.drugCode);
      }
    }

    return recentCodes;
  }
}

// 导出默认实例
export default new PrescriptionAdapter();
