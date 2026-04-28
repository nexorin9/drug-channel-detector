/**
 * POST /api/detect - 触发检测
 * 接收 { drugListFile, stockFile, prescriptionFile }，调用检测引擎，返回断裂清单
 */

import { Router, Request, Response } from 'express';
import { DetectionEngine } from '../../engine/detection_engine.js';
import { gapsStore } from '../store/gapsStore.js';
import { writeHistoryRecord } from './history.js';
import { NationalDrugListError } from '../../engine/adapters/national_drug_list_adapter.js';
import { PharmacyStockError } from '../../engine/adapters/pharmacy_stock_adapter.js';
import { PrescriptionError } from '../../engine/adapters/prescription_adapter.js';

const router = Router();

// 检测超时时间（30秒）
const DETECTION_TIMEOUT_MS = 30000;

// 创建检测引擎实例
const engine = new DetectionEngine({
  prescriptionDaysThreshold: 30,
  enableAutoMapping: true,
});

/**
 * 创建超时 Promise
 */
function withTimeout<T>(promise: Promise<T>, timeoutMs: number, operationName: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => {
        reject(new Error(`检测操作超时（${timeoutMs / 1000}秒）：${operationName}。这可能是由于文件过大或系统负载过高导致的。请稍后重试，或尝试使用更小的数据文件。`));
      }, timeoutMs)
    ),
  ]);
}

router.post('/', async (req: Request, res: Response) => {
  try {
    const { drugListFile, stockFile, prescriptionFile } = req.body as {
      drugListFile?: string;
      stockFile?: string;
      prescriptionFile?: string;
    };

    // 参数校验
    if (!drugListFile || typeof drugListFile !== 'string') {
      res.status(400).json({
        error: '缺少必需参数：drugListFile（医保目录文件路径）',
        example: { drugListFile: '/path/to/national_drug_list.xlsx' }
      });
      return;
    }

    if (!stockFile || typeof stockFile !== 'string') {
      res.status(400).json({
        error: '缺少必需参数：stockFile（药房库存文件路径）',
        example: { stockFile: '/path/to/pharmacy_stock.csv' }
      });
      return;
    }

    if (!prescriptionFile || typeof prescriptionFile !== 'string') {
      res.status(400).json({
        error: '缺少必需参数：prescriptionFile（处方明细文件路径）',
        example: { prescriptionFile: '/path/to/prescription.json' }
      });
      return;
    }

    if (!drugListFile.trim() || !stockFile.trim() || !prescriptionFile.trim()) {
      res.status(400).json({
        error: '文件路径参数不能为空'
      });
      return;
    }

    console.log(`[POST /api/detect] Starting detection with files:
  - drugListFile: ${drugListFile}
  - stockFile: ${stockFile}
  - prescriptionFile: ${prescriptionFile}`);

    // 调用检测引擎（带超时保护）
    const result = await withTimeout(
      engine.detect({
        drugListFile,
        stockFile,
        prescriptionFile,
      }),
      DETECTION_TIMEOUT_MS,
      '三路数据 JOIN 与断裂识别'
    );

    // 获取编码映射失败统计
    const codeMapper = engine.getCodeMapper();
    const failedLookupStats = codeMapper.getFailedLookupStats();

    // 获取告知函数据（用于后续生成）
    const noticeData = engine.getNoticeData(result.gaps);

    // 缓存结果，供 GET /api/gaps 使用
    gapsStore.setLatest({
      gaps: result.gaps,
      summary: {
        totalDrugs: result.summary.totalDrugs,
        doubleChannelCount: result.summary.doubleChannelCount,
        gapCount: result.summary.gapCount,
        prescriptionCount: result.summary.totalPrescriptionCount,
      },
      noticeData,
      detectedAt: new Date().toISOString(),
      duration: result.duration,
    });

    console.log(`[POST /api/detect] Detection complete:
  - totalDrugs: ${result.summary.totalDrugs}
  - doubleChannelCount: ${result.summary.doubleChannelCount}
  - gapCount: ${result.summary.gapCount}
  - failedMappings: ${failedLookupStats.count}
  - duration: ${result.duration}ms`);

    // 写入历史记录
    writeHistoryRecord({
      timestamp: new Date().toISOString(),
      drugListFile,
      stockFile,
      prescriptionFile,
      summary: {
        totalDrugs: result.summary.totalDrugs,
        doubleChannelCount: result.summary.doubleChannelCount,
        gapCount: result.summary.gapCount,
        prescriptionCount: result.summary.totalPrescriptionCount,
      },
      gapCount: result.summary.gapCount,
      duration: result.duration,
    });

    // 构建响应，包含映射失败警告（如果有）
    const response: Record<string, unknown> = {
      success: true,
      gaps: result.gaps,
      summary: {
        totalDrugs: result.summary.totalDrugs,
        gapCount: result.summary.gapCount,
        prescriptionCount: result.summary.totalPrescriptionCount,
        doubleChannelCount: result.summary.doubleChannelCount,
      },
      duration: result.duration,
    };

    // 如果有编码映射失败，添加警告信息
    if (failedLookupStats.count > 0) {
      response.warnings = response.warnings || [];
      (response.warnings as Array<Record<string, unknown>>).push({
        type: 'mapping_failure',
        message: `有 ${failedLookupStats.count} 个药品编码未能映射到医保目录编码，这些药品可能不会被正确检测`,
        hint: '请联系管理员添加编码映射关系，或检查药品编码是否正确',
        affectedCodes: failedLookupStats.uniqueCodes.slice(0, 10), // 只显示前10个
        totalFailed: failedLookupStats.count,
      });
    }

    res.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    console.error(`[POST /api/detect] Error: ${message}`);

    // 处理自定义错误类型
    if (error instanceof NationalDrugListError) {
      const errorResponse: Record<string, unknown> = {
        error: '医保目录文件读取失败',
        code: error.code,
        details: error.message,
      };

      // 根据错误代码添加建议
      if (error.code === 'MISSING_COLUMNS') {
        errorResponse.hint = '请检查 Excel/CSV 文件的列名是否包含：药品编码、药品名称';
      } else if (error.code === 'EMPTY_DATA') {
        errorResponse.hint = '文件没有有效数据行，请确保文件内容不为空';
      } else if (error.code === 'FILE_NOT_FOUND') {
        errorResponse.hint = '请检查文件路径是否正确，文件是否存在';
      }

      res.status(400).json(errorResponse);
      return;
    }

    if (error instanceof PharmacyStockError) {
      const errorResponse: Record<string, unknown> = {
        error: '药房库存文件读取失败',
        code: error.code,
        details: error.message,
      };

      if (error.code === 'MISSING_COLUMNS') {
        errorResponse.hint = '请检查 CSV 文件的列名是否包含：院内药品编码、药品名称';
      } else if (error.code === 'EMPTY_DATA') {
        errorResponse.hint = '文件没有有效数据行，请确保文件内容不为空';
      } else if (error.code === 'FILE_NOT_FOUND') {
        errorResponse.hint = '请检查文件路径是否正确，文件是否存在';
      }

      res.status(400).json(errorResponse);
      return;
    }

    if (error instanceof PrescriptionError) {
      const errorResponse: Record<string, unknown> = {
        error: '处方明细文件读取失败',
        code: error.code,
        details: error.message,
      };

      if (error.code === 'MISSING_COLUMNS') {
        errorResponse.hint = '请检查文件（JSON/CSV）的列名是否包含：处方ID、药品编码';
      } else if (error.code === 'EMPTY_DATA') {
        errorResponse.hint = '文件没有有效数据行，请确保文件内容不为空';
      } else if (error.code === 'FILE_NOT_FOUND') {
        errorResponse.hint = '请检查文件路径是否正确，文件是否存在';
      }

      res.status(400).json(errorResponse);
      return;
    }

    // 检查是否是超时错误
    if (message.includes('超时')) {
      res.status(408).json({
        error: '检测操作超时',
        details: message,
        hint: '请稍后重试，或尝试使用更小的数据文件。如果问题持续存在，请联系系统管理员。'
      });
      return;
    }

    // 区分文件不存在与其他错误
    if (message.includes('ENOENT') || message.includes('not found') || message.includes('不存在')) {
      res.status(404).json({
        error: '文件不存在，请检查文件路径是否正确',
        details: message
      });
      return;
    }

    res.status(500).json({
      error: '检测执行失败',
      details: message,
      hint: '如果问题持续存在，请联系系统管理员'
    });
  }
});

export default router;
