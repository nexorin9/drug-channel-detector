import { useState, useEffect } from 'react';

interface HistoryPageProps {
  onBack?: () => void;
}

interface HistoryRecord {
  timestamp: string;
  drugListFile: string;
  stockFile: string;
  prescriptionFile: string;
  gapCount: number;
  summary: {
    totalDrugs: number;
    doubleChannelCount: number;
    gapCount: number;
    prescriptionCount: number;
  };
  duration: number;
}

export default function HistoryPage({ onBack }: HistoryPageProps) {
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<HistoryRecord | null>(null);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/history');
      const data = await response.json();
      if (data.success) {
        setRecords(data.records);
      } else {
        setError(data.error || '获取历史记录失败');
      }
    } catch (err) {
      setError('网络错误，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getFileName = (filePath: string) => {
    return filePath.split(/[/\\]/).pop() || filePath;
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold text-gray-800">检测历史记录</h2>
        <div className="flex gap-2">
          <button
            onClick={fetchHistory}
            className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
          >
            刷新
          </button>
          {onBack && (
            <button
              onClick={onBack}
              className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600"
            >
              返回
            </button>
          )}
        </div>
      </div>

      {loading && (
        <div className="text-center py-8 text-gray-500">
          加载中...
        </div>
      )}

      {error && (
        <div className="text-center py-8 text-red-500">
          {error}
        </div>
      )}

      {!loading && !error && records.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          暂无历史记录
        </div>
      )}

      {!loading && !error && records.length > 0 && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="text-left py-3 px-4">检测时间</th>
                  <th className="text-left py-3 px-4">医保目录</th>
                  <th className="text-left py-3 px-4">药房库存</th>
                  <th className="text-left py-3 px-4">处方明细</th>
                  <th className="text-left py-3 px-4">断裂数量</th>
                  <th className="text-left py-3 px-4">耗时</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record, index) => (
                  <tr
                    key={index}
                    className="border-b hover:bg-gray-50 cursor-pointer"
                    onClick={() => setSelectedRecord(record)}
                  >
                    <td className="py-3 px-4">{formatDate(record.timestamp)}</td>
                    <td className="py-3 px-4 text-sm text-gray-600">
                      {getFileName(record.drugListFile)}
                    </td>
                    <td className="py-3 px-4 text-sm text-gray-600">
                      {getFileName(record.stockFile)}
                    </td>
                    <td className="py-3 px-4 text-sm text-gray-600">
                      {getFileName(record.prescriptionFile)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-1 rounded text-xs ${
                        record.gapCount > 0
                          ? 'bg-red-100 text-red-700'
                          : 'bg-green-100 text-green-700'
                      }`}>
                        {record.gapCount} 条
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-gray-600">
                      {record.duration}ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedRecord && (
            <div className="mt-6 p-4 bg-gray-50 rounded-lg">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-semibold text-gray-800">详情 - {formatDate(selectedRecord.timestamp)}</h3>
                <button
                  onClick={() => setSelectedRecord(null)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  关闭
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">总药品数：</span>
                  <span className="font-medium">{selectedRecord.summary.totalDrugs}</span>
                </div>
                <div>
                  <span className="text-gray-500">双通道药品：</span>
                  <span className="font-medium">{selectedRecord.summary.doubleChannelCount}</span>
                </div>
                <div>
                  <span className="text-gray-500">断裂数量：</span>
                  <span className="font-medium text-red-600">{selectedRecord.summary.gapCount}</span>
                </div>
                <div>
                  <span className="text-gray-500">处方数量：</span>
                  <span className="font-medium">{selectedRecord.summary.prescriptionCount}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500">医保目录：</span>
                  <span className="font-medium">{selectedRecord.drugListFile}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500">药房库存：</span>
                  <span className="font-medium">{selectedRecord.stockFile}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500">处方明细：</span>
                  <span className="font-medium">{selectedRecord.prescriptionFile}</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}