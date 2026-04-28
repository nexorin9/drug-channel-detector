/**
 * GET /api/stock - 药房库存API
 * 接收 file 参数（库存文件路径），调用 pharmacy_stock_adapter，返回 PharmacyStockItem[]
 */

import { Router, Request, Response } from 'express';
import { PharmacyStockAdapter, PharmacyStockError } from '../../engine/adapters/pharmacy_stock_adapter.js';

const router = Router();
const adapter = new PharmacyStockAdapter();

router.get('/', async (req: Request, res: Response) => {
  try {
    const { file } = req.query;

    if (!file || typeof file !== 'string') {
      res.status(400).json({
        error: '缺少必需参数：file（库存文件路径）',
        example: '/api/stock?file=/path/to/pharmacy_stock.csv'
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
    console.error(`[GET /api/stock] Error:`, error);

    if (error instanceof PharmacyStockError) {
      const errorResponse: Record<string, unknown> = {
        error: '药房库存文件读取失败',
        code: error.code,
        details: error.message,
      };

      // 根据错误代码添加建议
      if (error.code === 'MISSING_COLUMNS') {
        errorResponse.hint = '请检查 CSV 文件的列名是否包含：院内药品编码（也可用：院内编码、药品编码、编码、hospital_code、code）、药品名称（也可用：名称、drug_name、name）';
      } else if (error.code === 'EMPTY_DATA') {
        errorResponse.hint = '文件没有有效数据行，请确保文件内容不为空';
      } else if (error.code === 'FILE_NOT_FOUND') {
        errorResponse.hint = '请检查文件路径是否正确，文件是否存在';
      } else if (error.code === 'INVALID_FORMAT') {
        errorResponse.hint = '请确保文件是有效的 CSV 格式';
      } else if (error.code === 'PARSE_ERROR') {
        errorResponse.hint = '文件格式错误，无法解析。请检查文件内容是否损坏。';
      }

      res.status(400).json(errorResponse);
      return;
    }

    const message = error instanceof Error ? error.message : '未知错误';
    res.status(500).json({
      error: '读取药房库存失败',
      details: message
    });
  }
});

export default router;