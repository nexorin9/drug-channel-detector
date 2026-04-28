/**
 * LLM 辅助告知函生成器
 * 调用 LLM（GPT/Claude）根据断裂详情生成正式告知函正文
 * fallback 到模板填充
 */

import { NoticeData, NoticeOutput } from '../../shared/types.js';
import { NoticeTemplateService } from './notice_template_service.js';
import dotenv from 'dotenv';

dotenv.config();

// LLM API 配置
const LLM_API_KEY = process.env.LLM_API_KEY || '';
const LLM_BASE_URL = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
const LLM_MODEL = process.env.LLM_MODEL || 'gpt-4o-mini';
const LLM_TIMEOUT = parseInt(process.env.LLM_TIMEOUT || '30000', 10);

export interface LlmNoticeGeneratorOptions {
  // 是否启用 LLM（false 则只用模板）
  enabled?: boolean;
  // 模型名称
  model?: string;
  // Base URL
  baseUrl?: string;
  // 超时时间（毫秒）
  timeout?: number;
  // 回退到模板服务
  fallbackToTemplate?: boolean;
}

export class LlmNoticeGenerator {
  private options: Required<LlmNoticeGeneratorOptions>;
  private templateService: NoticeTemplateService;

  constructor(options: LlmNoticeGeneratorOptions = {}) {
    this.options = {
      enabled: options.enabled ?? false,
      model: options.model || LLM_MODEL,
      baseUrl: options.baseUrl || LLM_BASE_URL,
      timeout: options.timeout || LLM_TIMEOUT,
      fallbackToTemplate: options.fallbackToTemplate ?? true,
    };
    this.templateService = new NoticeTemplateService();
  }

  /**
   * 检查 LLM 是否可用
   */
  isAvailable(): boolean {
    return this.options.enabled && !!LLM_API_KEY;
  }

  /**
   * 使用 LLM 生成告知函
   * @param gapRecords 断裂记录数组
   * @returns 生成的告知函内容
   */
  async generate(gapRecords: NoticeData[]): Promise<NoticeOutput> {
    if (!this.isAvailable()) {
      // 直接使用模板生成
      return this.generateFromTemplate(gapRecords);
    }

    try {
      return await this.callLlm(gapRecords);
    } catch (error) {
      console.error('[LlmNoticeGenerator] LLM 调用失败:', error);
      if (this.options.fallbackToTemplate) {
        console.log('[LlmNoticeGenerator] 回退到模板生成');
        return this.generateFromTemplate(gapRecords);
      }
      throw error;
    }
  }

  /**
   * 生成单条告知函
   */
  async generateSingle(noticeData: NoticeData): Promise<NoticeOutput> {
    return this.generate([noticeData]);
  }

  /**
   * 调用 LLM API
   */
  private async callLlm(gapRecords: NoticeData[]): Promise<NoticeOutput> {
    const prompt = this.buildPrompt(gapRecords);

    const response = await fetch(`${this.options.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: this.options.model,
        messages: [
          {
            role: 'system',
            content: `你是医院医保办的工作人员，擅长撰写正式的申诉文件和告知函。
请根据提供的信息生成一份正式的《药品保障异常告知函》。
要求：
1. 语言正式、客观，符合医院文书规范
2. 内容包含：异常药品信息、断裂详情、建议措施
3. 避免使用过于情绪化的表达
4. 重点说明"目录有/库房无/处方不拦截"的断裂链条
5. 建议措施要具体、可操作`
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 2000,
      }),
      signal: AbortSignal.timeout(this.options.timeout),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LLM API 错误: ${response.status} - ${errorText}`);
    }

    const result = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = result.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('LLM 返回内容为空');
    }

    // 将 LLM 返回内容包装成 NoticeOutput
    return {
      html: this.wrapInTemplate(content),
      plainText: content,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * 构建 LLM prompt
   */
  private buildPrompt(gapRecords: NoticeData[]): string {
    const lines: string[] = [
      '请生成《药品保障异常告知函》，内容如下：',
      ''
    ];

    for (const record of gapRecords) {
      lines.push(`【异常药品】`);
      lines.push(`- 药品名称：${record.drugName}`);
      lines.push(`- 药品编码：${record.drugCode}`);
      lines.push(`- 断裂详情：${record.gapDetails}`);
      lines.push(`- 相关处方数：${record.relatedPrescriptionCount} 条（近30天）`);
      lines.push(`- 检测日期：${record.detectionDate}`);
      if (record.suggestions.length > 0) {
        lines.push(`- 建议措施：${record.suggestions.join('；')}`);
      }
      lines.push('');
    }

    lines.push('请直接输出告知函正文，不需要额外的说明文字。');

    return lines.join('\n');
  }

  /**
   * 将 LLM 内容包装成 HTML 模板
   */
  private wrapInTemplate(content: string): string {
    const escapedContent = content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/\n/g, '<br/>');

    return `<div class="llm-generated-notice">
<h2>药品保障异常告知函</h2>
<div class="notice-content">
${escapedContent}
</div>
<div class="notice-footer">
<p><em>本告知函由系统辅助生成，如有疑问请联系医保办。</em></p>
</div>
</div>`;
  }

  /**
   * 使用模板生成（fallback）
   */
  private generateFromTemplate(gapRecords: NoticeData[]): NoticeOutput {
    if (gapRecords.length === 0) {
      return {
        html: '<p>无异常记录</p>',
        plainText: '无异常记录',
        generatedAt: new Date().toISOString(),
      };
    }

    if (gapRecords.length === 1) {
      return this.templateService.generateFromNoticeData(gapRecords[0]);
    }

    // 批量生成
    return this.templateService.generateBatch(gapRecords);
  }
}

// 导出单例
export const llmNoticeGenerator = new LlmNoticeGenerator({
  enabled: !!LLM_API_KEY,
});