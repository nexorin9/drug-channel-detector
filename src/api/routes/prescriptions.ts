/**
 * GET /api/prescriptions - 处方明细API
 * 接收 file 参数（处方文件路径），调用 prescription_adapter，返回 PrescriptionItem[]
 */

import { Router, Request, Response } from 'express';
import { PrescriptionAdapter, PrescriptionError } from '../../engine/adapters/prescription_adapter.js';

const router = Router();
const adapter = new PrescriptionAdapter();

router.get('/', async (req: Request, res: Response) => {
  try {
    const { file } = req.query;

    if (!file || typeof file !== 'string') {
      res.status(400).json({
        error: '缺少必需参数：file（处方文件路径）',
        example: '/api/prescriptions?file=/path/to/prescription.json'
      });
      return;
    }

    // 验证文件路径
    if (!file.trim()) {
      res.status(400).json({
        error: 'file 参数不能为空'
      });
      return;
    }

    const items = await adapter.fromFile(file);

    res.json({
      success: true,
      data: items,
      stats: adapter.getStats(items)
    });
  } catch (error) {
    console.error(`[GET /api/prescriptions] Error:`, error);

    if (error instanceof PrescriptionError) {
      const errorResponse: Record<string, unknown> = {
        error: '处方明细文件读取失败',
        code: error.code,
        details: error.message,
      };

      // 根据错误代码添加建议
      if (error.code === 'MISSING_COLUMNS') {
        errorResponse.hint = '请检查文件（JSON/CSV）的列名是否包含：处方ID（也可用：prescription_id、prescriptionId、id）、药品编码（也可用：drug_code、drugCode、code）';
      } else if (error.code === 'EMPTY_DATA') {
        errorResponse.hint = '文件没有有效数据行，请确保文件内容不为空';
      } else if (error.code === 'FILE_NOT_FOUND') {
        errorResponse.hint = '请检查文件路径是否正确，文件是否存在';
      } else if (error.code === 'INVALID_FORMAT') {
        errorResponse.hint = 'JSON 文件格式错误，请确保是有效的 JSON 数组格式，例如: [{"处方ID": "RX001", "药品编码": "H001", ...}]';
      } else if (error.code === 'PARSE_ERROR') {
        errorResponse.hint = '文件格式错误，无法解析。请检查文件内容是否损坏。';
      }

      res.status(400).json(errorResponse);
      return;
    }

    const message = error instanceof Error ? error.message : '未知错误';
    res.status(500).json({
      error: '读取处方明细失败',
      details: message
    });
  }
});

export default router;