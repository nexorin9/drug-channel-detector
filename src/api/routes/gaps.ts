/**
 * GET /api/gaps - 获取异常清单
 * 返回最近一次检测的 GapRecord[]，支持 ?format=csv 参数导出 CSV
 */

import { Router, Request, Response } from 'express';
import { gapsStore } from '../store/gapsStore.js';
import { GapRecord } from '../../shared/types.js';

const router = Router();

/**
 * 将 GapRecord[] 转换为 CSV 格式
 */
function gapsToCsv(gaps: GapRecord[]): string {
  const headers = [
    'ID',
    '药品编码',
    '药品名称',
    '断裂类型',
    '库存状态',
    '相关处方数',
    '发现时间',
    '建议措施',
  ];

  const rows = gaps.map(gap => [
    gap.id,
    gap.drugCode,
    gap.drugName,
    gap.gapType,
    gap.stockStatus,
    gap.relatedPrescriptionCount.toString(),
    gap.detectedAt,
    gap.suggestion || '',
  ]);

  // 转义 CSV 特殊字符
  const escapeCsvField = (field: string): string => {
    if (field.includes(',') || field.includes('"') || field.includes('\n')) {
      return `"${field.replace(/"/g, '""')}"`;
    }
    return field;
  };

  const csvLines = [
    headers.map(escapeCsvField).join(','),
    ...rows.map(row => row.map(escapeCsvField).join(',')),
  ];

  return csvLines.join('\n');
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const { format } = req.query as { format?: string };

    // 检查是否有缓存的检测结果
    if (!gapsStore.hasResult()) {
      res.status(404).json({
        error: '暂无检测结果，请先调用 POST /api/detect 进行检测',
        example: {
          method: 'POST',
          path: '/api/detect',
          body: {
            drugListFile: '/path/to/national_drug_list.xlsx',
            stockFile: '/path/to/pharmacy_stock.csv',
            prescriptionFile: '/path/to/prescription.json',
          },
        },
      });
      return;
    }

    const gaps = gapsStore.getGaps();
    const summary = gapsStore.getSummary();

    // 如果请求 CSV 格式
    if (format === 'csv') {
      const csv = gapsToCsv(gaps);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="gap_records_${new Date().toISOString().slice(0, 10)}.csv"`
      );
      res.send(csv);
      return;
    }

    // 返回 JSON 格式
    res.json({
      success: true,
      gaps,
      summary,
      detectedAt: gapsStore.getLatest()?.detectedAt,
      count: gaps.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    console.error(`[GET /api/gaps] Error: ${message}`);

    res.status(500).json({
      error: '获取异常清单失败',
      details: message,
    });
  }
});

export default router;
