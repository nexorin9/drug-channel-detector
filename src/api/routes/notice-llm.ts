/**
 * POST /api/notice-llm - LLM 增强版告知函
 * 接收 gapIds，调用 llm_notice_generator 生成增强版告知函（含原因分析、申诉要点）
 */

import { Router, Request, Response } from 'express';
import { llmNoticeGenerator } from '../../engine/services/llm_notice_generator.js';
import { gapsStore } from '../store/gapsStore.js';
import { NoticeData } from '../../shared/types.js';

const router = Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const { gapIds, useLlm } = req.body as {
      gapIds?: string[];
      useLlm?: boolean;
    };

    // 检查是否有检测结果
    if (!gapsStore.hasResult()) {
      res.status(404).json({
        error: '请先执行检测',
        hint: '调用 POST /api/detect 进行检测'
      });
      return;
    }

    // 获取断裂记录
    let gaps = gapsStore.getGaps();

    // 如果提供了 gapIds，过滤
    if (gapIds && Array.isArray(gapIds) && gapIds.length > 0) {
      gaps = gapsStore.getGapsByIds(gapIds);
      if (gaps.length === 0) {
        res.status(404).json({
          error: '未找到指定的断裂记录',
          providedIds: gapIds
        });
        return;
      }
    }

    // 构建 NoticeData 数组
    const noticeDataList: NoticeData[] = gaps.map(gap => ({
      drugName: gap.drugName,
      drugCode: gap.drugCode,
      gapDetails: `${gap.stockStatus}；相关处方 ${gap.relatedPrescriptionCount} 条（近30天）`,
      suggestions: gap.suggestion?.split('；').filter(s => s.trim()) ?? [
        '立即补充库存或申请临时采购',
        '评估是否存在供应链问题',
        '如有需要可启动申诉流程'
      ],
      detectionDate: gap.detectedAt,
      relatedPrescriptionCount: gap.relatedPrescriptionCount,
    }));

    // 确定是否使用 LLM
    const shouldUseLlm = useLlm !== false && llmNoticeGenerator.isAvailable();

    if (shouldUseLlm) {
      console.log(`[POST /api/notice-llm] 使用 LLM 生成 ${noticeDataList.length} 条告知函`);

      const result = await llmNoticeGenerator.generate(noticeDataList);

      res.json({
        success: true,
        count: noticeDataList.length,
        gapIds: gaps.map(g => g.id),
        html: result.html,
        plainText: result.plainText,
        generatedAt: result.generatedAt,
        source: 'llm',
      });
    } else {
      console.log(`[POST /api/notice-llm] 使用模板生成 ${noticeDataList.length} 条告知函`);

      // 使用模板生成
      const templateService = await import('../../engine/services/notice_template_service.js')
        .then(m => new m.NoticeTemplateService());

      const result = templateService.generateBatch(noticeDataList);

      res.json({
        success: true,
        count: noticeDataList.length,
        gapIds: gaps.map(g => g.id),
        html: result.html,
        plainText: result.plainText,
        generatedAt: result.generatedAt,
        source: 'template',
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    console.error(`[POST /api/notice-llm] Error: ${message}`);

    res.status(500).json({
      error: '生成告知函失败',
      details: message
    });
  }
});

export default router;