/**
 * POST /api/notice - 生成告知函
 * 接收 { gapIds }，调用 notice_template_service 生成 HTML 格式告知函，返回 { html, plainText }
 */

import { Router, Request, Response } from 'express';
import { gapsStore } from '../store/gapsStore.js';
import { NoticeTemplateService } from '../../engine/services/notice_template_service.js';
import { GapRecord } from '../../shared/types.js';

const router = Router();

// 创建告知函服务实例
const noticeService = new NoticeTemplateService();

/**
 * 请求体类型
 */
interface NoticeRequest {
  gapIds?: string[];
  generateAll?: boolean;
}

router.post('/', async (req: Request, res: Response) => {
  try {
    const { gapIds, generateAll } = req.body as NoticeRequest;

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

    let gaps: GapRecord[] = [];

    if (generateAll) {
      // 生成所有断裂记录的告知函
      gaps = gapsStore.getGaps();
    } else if (gapIds && gapIds.length > 0) {
      // 按 ID 批量获取断裂记录
      gaps = gapsStore.getGapsByIds(gapIds);
    } else {
      res.status(400).json({
        error: '请提供 gapIds 数组或设置 generateAll: true',
        example: {
          gapIds: ['gap_id_1', 'gap_id_2'],
          generateAll: true,
        },
      });
      return;
    }

    if (gaps.length === 0) {
      res.status(404).json({
        error: '未找到指定的断裂记录',
        requestedIds: gapIds,
      });
      return;
    }

    // 生成告知函
    let result: { html: string; plainText: string };

    if (gaps.length === 1) {
      // 单条告知函
      const output = noticeService.generateFromGapRecord(gaps[0]);
      result = {
        html: output.html,
        plainText: output.plainText,
      };
    } else {
      // 批量生成（合并 HTML）
      result = {
        html: noticeService.generateBatchHtml(gaps),
        plainText: gaps
          .map(gap => noticeService.generateFromGapRecord(gap).plainText)
          .join('\n\n' + '═'.repeat(50) + '\n\n'),
      };
    }

    res.json({
      success: true,
      count: gaps.length,
      gapIds: gaps.map(g => g.id),
      html: result.html,
      plainText: result.plainText,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    console.error(`[POST /api/notice] Error: ${message}`);

    res.status(500).json({
      error: '生成告知函失败',
      details: message,
    });
  }
});

export default router;