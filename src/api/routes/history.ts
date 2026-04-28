/**
 * GET /api/history - 检测历史记录
 * 返回最近10条检测记录列表
 * 每次 POST /api/detect 将结果写入 data/detection_history.jsonl
 */

import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';

const router = Router();

// 历史记录文件路径
const HISTORY_FILE = path.join(process.cwd(), 'data', 'detection_history.jsonl');

// 确保 data 目录存在
function ensureDataDir(): void {
  const dataDir = path.dirname(HISTORY_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

/**
 * 写入历史记录
 */
export function writeHistoryRecord(record: {
  timestamp: string;
  drugListFile: string;
  stockFile: string;
  prescriptionFile: string;
  summary: {
    totalDrugs: number;
    doubleChannelCount: number;
    gapCount: number;
    prescriptionCount: number;
  };
  gapCount: number;
  duration: number;
}): void {
  ensureDataDir();

  const line = JSON.stringify(record) + '\n';
  fs.appendFileSync(HISTORY_FILE, line, 'utf-8');
}

/**
 * 读取历史记录
 */
function readHistoryRecords(limit = 10): any[] {
  ensureDataDir();

  if (!fs.existsSync(HISTORY_FILE)) {
    return [];
  }

  const content = fs.readFileSync(HISTORY_FILE, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());

  // 返回最近 limit 条记录（倒序）
  return lines.slice(-limit).reverse().map(line => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

// GET /api/history - 获取检测历史
router.get('/', (_req: Request, res: Response) => {
  try {
    const records = readHistoryRecords(10);

    res.json({
      success: true,
      count: records.length,
      records: records.map(r => ({
        timestamp: r.timestamp,
        drugListFile: r.drugListFile,
        stockFile: r.stockFile,
        prescriptionFile: r.prescriptionFile,
        gapCount: r.gapCount,
        summary: r.summary,
        duration: r.duration,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    console.error(`[GET /api/history] Error: ${message}`);

    res.status(500).json({
      error: '读取历史记录失败',
      details: message,
    });
  }
});

// GET /api/history/:timestamp - 获取特定时间的历史详情
router.get('/:timestamp', (req: Request, res: Response) => {
  try {
    const { timestamp } = req.params;

    if (!fs.existsSync(HISTORY_FILE)) {
      res.status(404).json({
        error: '历史记录文件不存在'
      });
      return;
    }

    const content = fs.readFileSync(HISTORY_FILE, 'utf-8');
    const lines = content.split('\n').filter(line => line.trim());

    // 找到匹配的记录
    const record = lines.find(line => {
      try {
        const parsed = JSON.parse(line);
        return parsed.timestamp === timestamp;
      } catch {
        return false;
      }
    });

    if (!record) {
      res.status(404).json({
        error: '未找到指定的历史记录',
        timestamp,
      });
      return;
    }

    res.json({
      success: true,
      record: JSON.parse(record),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    console.error(`[GET /api/history/:timestamp] Error: ${message}`);

    res.status(500).json({
      error: '读取历史记录失败',
      details: message,
    });
  }
});

export default router;