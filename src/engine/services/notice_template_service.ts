/**
 * 告知函模板服务
 * 实现《药品保障异常告知函》模板数据结构（抬头、药品信息格、断裂说明、建议措施、落款）
 * 含 placeholder 替换逻辑
 */

import { NoticeTemplate, NoticeData, NoticeOutput, GapRecord } from '../../shared/types.js';

export interface NoticeTemplateServiceOptions {
  // 医院名称
  hospitalName?: string;
  // 部门名称
  departmentName?: string;
  // 联系地址
  contactAddress?: string;
  // 联系电话
  contactPhone?: string;
}

/**
 * 告知函模板服务
 */
export class NoticeTemplateService {
  private options: Required<NoticeTemplateServiceOptions>;
  private defaultTemplate: NoticeTemplate;

  constructor(options: NoticeTemplateServiceOptions = {}) {
    this.options = {
      hospitalName: options.hospitalName ?? 'XX医院',
      departmentName: options.departmentName ?? '医保管理办公室',
      contactAddress: options.contactAddress ?? 'XX市XX区XX路XX号',
      contactPhone: options.contactPhone ?? 'XXXX-XXXXXXX',
    };

    this.defaultTemplate = this.createDefaultTemplate();
  }

  /**
   * 创建默认告知函模板
   */
  private createDefaultTemplate(): NoticeTemplate {
    const templateContent = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>药品保障异常告知函</title>
  <style>
    body {
      font-family: "SimSun", "宋体", serif;
      font-size: 14px;
      line-height: 1.8;
      color: #333;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
    }
    .title {
      font-size: 22px;
      font-weight: bold;
      margin-bottom: 10px;
    }
    .doc-number {
      font-size: 12px;
      color: #666;
    }
    .section {
      margin-bottom: 20px;
    }
    .section-title {
      font-weight: bold;
      margin-bottom: 10px;
      font-size: 15px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
    }
    th, td {
      border: 1px solid #333;
      padding: 8px 12px;
      text-align: left;
    }
    th {
      background-color: #f5f5f5;
      font-weight: bold;
      width: 30%;
    }
    .gap-detail {
      background-color: #fff3cd;
      padding: 10px;
      border-left: 3px solid #ffc107;
      margin: 10px 0;
    }
    .suggestions {
      list-style: none;
      padding-left: 0;
    }
    .suggestions li {
      padding: 5px 0;
      padding-left: 20px;
      position: relative;
    }
    .suggestions li::before {
      content: "●";
      position: absolute;
      left: 0;
      color: #333;
    }
    .footer {
      margin-top: 40px;
      text-align: right;
    }
    .signature {
      margin-top: 20px;
      text-align: right;
    }
    .date {
      margin-bottom: 10px;
    }
    .seal-note {
      font-size: 12px;
      color: #999;
      margin-top: 5px;
    }
    @media print {
      body {
        padding: 20px;
      }
      .no-print {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">{{HOSPITAL_NAME}}</div>
    <div class="title">药品保障异常告知函</div>
    <div class="doc-number">文号：YB-{{YEAR}}-{{DOC_NUMBER}}</div>
  </div>

  <div class="section">
    <p>致：{{DEPARTMENT_NAME}}</p>
    <p>我部门在例行药品保障监测中，发现以下双通道药品存在保障异常情况，请贵部门根据以下信息及时处理：</p>
  </div>

  <div class="section">
    <div class="section-title">一、异常药品信息</div>
    <table>
      <tr>
        <th>药品名称</th>
        <td>{{DRUG_NAME}}</td>
      </tr>
      <tr>
        <th>药品编码</th>
        <td>{{DRUG_CODE}}</td>
      </tr>
      <tr>
        <th>相关处方数</th>
        <td>{{PRESCRIPTION_COUNT}} 条（近30天）</td>
      </tr>
      <tr>
        <th>库存状态</th>
        <td>{{STOCK_STATUS}}</td>
      </tr>
      <tr>
        <th>检测日期</th>
        <td>{{DETECTION_DATE}}</td>
      </tr>
    </table>
  </div>

  <div class="section">
    <div class="section-title">二、断裂详情</div>
    <div class="gap-detail">
      {{GAP_DETAILS}}
    </div>
  </div>

  <div class="section">
    <div class="section-title">三、建议措施</div>
    <ul class="suggestions">
      {{SUGGESTIONS}}
    </ul>
  </div>

  <div class="section">
    <p>请贵部门重视上述问题，尽快落实整改措施。我部门将持续跟踪处理结果，如有疑问请联系我部门。</p>
  </div>

  <div class="footer">
    <div class="signature">
      <div class="date">{{CURRENT_DATE}}</div>
      <div>{{HOSPITAL_NAME}}</div>
      <div>{{DEPARTMENT_NAME}}</div>
    </div>
    <div class="seal-note">（加盖公章处）</div>
  </div>

  <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
    <p>本函件由国谈药双通道保障联动检测器系统自动生成</p>
    <p>如有疑问，请联系：{{CONTACT_PHONE}}</p>
  </div>
</body>
</html>`;

    return {
      id: 'default_notice_template',
      name: '药品保障异常告知函（标准版）',
      content: templateContent,
      placeholders: [
        'HOSPITAL_NAME',
        'YEAR',
        'DOC_NUMBER',
        'DEPARTMENT_NAME',
        'DRUG_NAME',
        'DRUG_CODE',
        'PRESCRIPTION_COUNT',
        'STOCK_STATUS',
        'DETECTION_DATE',
        'GAP_DETAILS',
        'SUGGESTIONS',
        'CURRENT_DATE',
        'CONTACT_PHONE',
      ],
    };
  }

  /**
   * 填充模板
   * @param noticeData 告知函数据
   * @returns 填充后的 NoticeOutput
   */
  fillTemplate(noticeData: NoticeData): NoticeOutput {
    const now = new Date();
    const year = now.getFullYear().toString();
    const docNumber = this.generateDocNumber();
    const currentDate = this.formatDate(now);

    // 替换建议措施为 HTML 列表项
    const suggestionsHtml = noticeData.suggestions
      .map(s => `<li>${this.escapeHtml(s)}</li>`)
      .join('');

    // 构建替换映射
    const replacements: Record<string, string> = {
      '{{HOSPITAL_NAME}}': this.escapeHtml(this.options.hospitalName),
      '{{YEAR}}': year,
      '{{DOC_NUMBER}}': docNumber,
      '{{DEPARTMENT_NAME}}': this.escapeHtml(this.options.departmentName),
      '{{DRUG_NAME}}': this.escapeHtml(noticeData.drugName),
      '{{DRUG_CODE}}': this.escapeHtml(noticeData.drugCode),
      '{{PRESCRIPTION_COUNT}}': noticeData.relatedPrescriptionCount.toString(),
      '{{STOCK_STATUS}}': this.escapeHtml(noticeData.gapDetails.includes('库存为零') ? '库存为零' : noticeData.gapDetails),
      '{{DETECTION_DATE}}': this.formatDate(new Date(noticeData.detectionDate)),
      '{{GAP_DETAILS}}': this.escapeHtml(noticeData.gapDetails),
      '{{SUGGESTIONS}}': suggestionsHtml,
      '{{CURRENT_DATE}}': currentDate,
      '{{CONTACT_PHONE}}': this.escapeHtml(this.options.contactPhone),
    };

    // 执行替换
    let htmlContent = this.defaultTemplate.content;
    for (const [placeholder, value] of Object.entries(replacements)) {
      htmlContent = htmlContent.split(placeholder).join(value);
    }

    // 生成纯文本版本
    const plainText = this.generatePlainText(noticeData);

    return {
      html: htmlContent,
      plainText,
      generatedAt: now.toISOString(),
    };
  }

  /**
   * 从 NoticeData 生成告知函
   * @param noticeData 告知函数据
   * @returns NoticeOutput 告知函输出
   */
  generateFromNoticeData(noticeData: NoticeData): NoticeOutput {
    return this.fillTemplate(noticeData);
  }

  /**
   * 批量生成告知函（返回 NoticeOutput）
   * @param noticeDataList 告知函数据数组
   * @returns NoticeOutput 合并的告知函输出
   */
  generateBatch(noticeDataList: NoticeData[]): NoticeOutput {
    if (noticeDataList.length === 0) {
      return {
        html: '<p>无异常记录</p>',
        plainText: '无异常记录',
        generatedAt: new Date().toISOString(),
      };
    }

    const htmlParts = noticeDataList.map(data => this.fillTemplate(data).html);
    const plainTextParts = noticeDataList.map(data => this.fillTemplate(data).plainText);

    return {
      html: htmlParts.join('\n<hr/>\n'),
      plainText: plainTextParts.join('\n\n'),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * 从 GapRecord 生成告知函
   * @param gap GapRecord 断裂记录
   * @returns NoticeOutput 告知函输出
   */
  generateFromGapRecord(gap: GapRecord): NoticeOutput {
    const noticeData: NoticeData = {
      drugName: gap.drugName,
      drugCode: gap.drugCode,
      gapDetails: gap.stockStatus,
      suggestions: gap.suggestion?.split('；').filter(s => s.trim()) ?? [],
      detectionDate: gap.detectedAt,
      relatedPrescriptionCount: gap.relatedPrescriptionCount,
    };

    return this.fillTemplate(noticeData);
  }

  /**
   * 批量生成告知函（HTML 合并版）
   * @param gaps GapRecord[] 断裂记录数组
   * @returns 合并后的 HTML 文档
   */
  generateBatchHtml(gaps: GapRecord[]): string {
    if (gaps.length === 0) {
      return '<p>无异常记录</p>';
    }

    const noticesHtml = gaps
      .map(gap => this.generateFromGapRecord(gap).html)
      .join('\n<hr style="page-break-after: always; border: 0; border-top: 2px dashed #ccc;">\n');

    const totalCount = gaps.length;
    const totalPrescriptions = gaps.reduce((sum, g) => sum + g.relatedPrescriptionCount, 0);

    const summaryHeader = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>药品保障异常告知函汇总</title>
  <style>
    body { font-family: "SimSun", "宋体", serif; font-size: 14px; line-height: 1.8; }
    .summary { background: #f5f5f5; padding: 15px; margin-bottom: 20px; border-radius: 5px; }
    .summary h2 { margin-top: 0; }
  </style>
</head>
<body>
  <div class="summary">
    <h2>异常告知函汇总</h2>
    <p><strong>生成时间：</strong>${this.formatDate(new Date())}</p>
    <p><strong>异常药品数：</strong>${totalCount} 种</p>
    <p><strong>涉及处方数：</strong>${totalPrescriptions} 条</p>
  </div>
`;

    const summaryFooter = `
</body>
</html>`;

    return summaryHeader + noticesHtml + summaryFooter;
  }

  /**
   * 获取模板
   */
  getTemplate(): NoticeTemplate {
    return { ...this.defaultTemplate };
  }

  /**
   * 更新配置
   */
  updateOptions(options: Partial<NoticeTemplateServiceOptions>): void {
    Object.assign(this.options, options);
  }

  /**
   * 生成文档编号
   */
  private generateDocNumber(): string {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${timestamp}-${random}`;
  }

  /**
   * 格式化日期
   */
  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}年${month}月${day}日`;
  }

  /**
   * HTML 转义
   */
  private escapeHtml(text: string): string {
    const htmlEscapes: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return text.replace(/[&<>"']/g, char => htmlEscapes[char]);
  }

  /**
   * 生成纯文本版本
   */
  private generatePlainText(
    noticeData: NoticeData
  ): string {
    const lines: string[] = [
      '═'.repeat(50),
      `${this.options.hospitalName} 药品保障异常告知函`,
      '═'.repeat(50),
      '',
      `致：${this.options.departmentName}`,
      '',
      '一、异常药品信息',
      `  药品名称：${noticeData.drugName}`,
      `  药品编码：${noticeData.drugCode}`,
      `  相关处方数：${noticeData.relatedPrescriptionCount} 条（近30天）`,
      `  库存状态：${noticeData.gapDetails}`,
      `  检测日期：${this.formatDate(new Date(noticeData.detectionDate))}`,
      '',
      '二、断裂详情',
      `  ${noticeData.gapDetails}`,
      '',
      '三、建议措施',
      ...noticeData.suggestions.map((s, i) => `  ${i + 1}. ${s}`),
      '',
      '─'.repeat(50),
      `${this.options.departmentName}`,
      `${this.formatDate(new Date())}`,
      `（加盖公章处）`,
      '─'.repeat(50),
      '',
      `如有疑问，请联系：${this.options.contactPhone}`,
      '',
      `【本函件由国谈药双通道保障联动检测器系统自动生成】`,
    ];

    return lines.join('\n');
  }
}

// 导出默认实例
export default new NoticeTemplateService();
