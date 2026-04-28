/**
 * 断裂记录缓存存储
 * 保存最近一次检测结果，供 GET /api/gaps 使用
 */

import { GapRecord } from '../../shared/types.js';

export interface GapSummary {
  totalDrugs: number;
  doubleChannelCount: number;
  gapCount: number;
  prescriptionCount: number;
}

export interface NoticeDataItem {
  drugName: string;
  drugCode: string;
  gapDetails: string;
  suggestions: string[];
  detectionDate: string;
  relatedPrescriptionCount: number;
}

export interface StoredDetectionResult {
  gaps: GapRecord[];
  summary: GapSummary;
  noticeData: NoticeDataItem[];
  detectedAt: string;
  duration: number;
}

class GapsStore {
  private latest: StoredDetectionResult | null = null;

  /**
   * 设置最新检测结果
   */
  setLatest(result: StoredDetectionResult): void {
    this.latest = result;
  }

  /**
   * 获取最新检测结果
   */
  getLatest(): StoredDetectionResult | null {
    return this.latest;
  }

  /**
   * 获取断裂记录列表
   */
  getGaps(): GapRecord[] {
    return this.latest?.gaps ?? [];
  }

  /**
   * 获取检测摘要
   */
  getSummary(): GapSummary | null {
    return this.latest?.summary ?? null;
  }

  /**
   * 获取告知函数据
   */
  getNoticeData(): NoticeDataItem[] {
    return this.latest?.noticeData ?? [];
  }

  /**
   * 检查是否有缓存的检测结果
   */
  hasResult(): boolean {
    return this.latest !== null;
  }

  /**
   * 按 ID 获取断裂记录
   */
  getGapById(id: string): GapRecord | undefined {
    return this.latest?.gaps.find(g => g.id === id);
  }

  /**
   * 按 IDs 批量获取断裂记录
   */
  getGapsByIds(ids: string[]): GapRecord[] {
    if (!this.latest) return [];
    const idSet = new Set(ids);
    return this.latest.gaps.filter(g => idSet.has(g.id));
  }

  /**
   * 清除缓存
   */
  clear(): void {
    this.latest = null;
  }
}

// 导出单例
export const gapsStore = new GapsStore();
