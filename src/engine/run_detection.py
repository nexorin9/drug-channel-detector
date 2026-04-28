#!/usr/bin/env python3
"""
国谈药双通道保障联动检测器 - Python CLI
接收 JSON 参数（目录文件路径、库存文件路径、处方文件路径），调用检测引擎，输出 JSON 格式的 GapRecord[]
"""

import argparse
import json
import sys
import re
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional

import pandas as pd
import openpyxl


# ============ 类型定义 ============

class NationalDrugItem:
    """医保目录项"""
    def __init__(self, drug_code: str, drug_name: str, is_double_channel: bool = False,
                 specification: Optional[str] = None, usage_condition: Optional[str] = None,
                 payment_standard: Optional[float] = None, remark: Optional[str] = None):
        self.drug_code = drug_code
        self.drug_name = drug_name
        self.is_double_channel = is_double_channel
        self.specification = specification
        self.usage_condition = usage_condition
        self.payment_standard = payment_standard
        self.remark = remark

    def to_dict(self):
        return {
            "drugCode": self.drug_code,
            "drugName": self.drug_name,
            "isDoubleChannel": self.is_double_channel,
            "specification": self.specification,
            "usageCondition": self.usage_condition,
            "paymentStandard": self.payment_standard,
            "remark": self.remark
        }


class PharmacyStockItem:
    """药房库存项"""
    def __init__(self, hospital_code: str, drug_name: str, quantity: int = 0,
                 expiry_date: Optional[str] = None, unit: Optional[str] = None,
                 approval_number: Optional[str] = None):
        self.hospital_code = hospital_code
        self.drug_name = drug_name
        self.quantity = quantity
        self.expiry_date = expiry_date
        self.unit = unit
        self.approval_number = approval_number

    def to_dict(self):
        return {
            "hospitalCode": self.hospital_code,
            "drugName": self.drug_name,
            "quantity": self.quantity,
            "expiryDate": self.expiry_date,
            "unit": self.unit,
            "approvalNumber": self.approval_number
        }


class PrescriptionItem:
    """处方明细项"""
    def __init__(self, prescription_id: str, drug_code: str, prescription_time: str,
                 department: Optional[str] = None, doctor: Optional[str] = None,
                 drug_name: Optional[str] = None, usage: Optional[str] = None,
                 diagnosis: Optional[str] = None, patient_id: Optional[str] = None):
        self.prescription_id = prescription_id
        self.drug_code = drug_code
        self.prescription_time = prescription_time
        self.department = department
        self.doctor = doctor
        self.drug_name = drug_name
        self.usage = usage
        self.diagnosis = diagnosis
        self.patient_id = patient_id

    def to_dict(self):
        return {
            "prescriptionId": self.prescription_id,
            "drugCode": self.drug_code,
            "prescriptionTime": self.prescription_time,
            "department": self.department,
            "doctor": self.doctor,
            "drugName": self.drug_name,
            "usage": self.usage,
            "diagnosis": self.diagnosis,
            "patientId": self.patient_id
        }


class GapRecord:
    """断裂记录"""
    def __init__(self, gap_id: str, drug_code: str, drug_name: str, gap_type: str,
                 related_prescription_count: int, stock_status: str, detected_at: str,
                 national_drug=None, stock=None, suggestion: Optional[str] = None):
        self.id = gap_id
        self.drug_code = drug_code
        self.drug_name = drug_name
        self.gap_type = gap_type
        self.related_prescription_count = related_prescription_count
        self.stock_status = stock_status
        self.detected_at = detected_at
        self.national_drug = national_drug
        self.stock = stock
        self.suggestion = suggestion

    def to_dict(self):
        result = {
            "id": self.id,
            "drugCode": self.drug_code,
            "drugName": self.drug_name,
            "gapType": self.gap_type,
            "relatedPrescriptionCount": self.related_prescription_count,
            "stockStatus": self.stock_status,
            "detectedAt": self.detected_at,
            "suggestion": self.suggestion
        }
        if self.national_drug:
            result["nationalDrug"] = self.national_drug.to_dict() if hasattr(self.national_drug, 'to_dict') else self.national_drug
        if self.stock:
            result["stock"] = self.stock.to_dict() if hasattr(self.stock, 'to_dict') else self.stock
        return result


# ============ 列名查找工具 ============

def find_column(headers, possible_names):
    """查找匹配列名"""
    for name in possible_names:
        for header in headers:
            if header.strip() == name or header.strip().lower() == name.lower():
                return header
    return None


def to_number(value):
    """尝试转换为数字"""
    if value is None or value == '':
        return 0
    if isinstance(value, (int, float)):
        return value
    try:
        return float(str(value).replace(',', '').strip())
    except:
        return 0


def to_boolean(value):
    """尝试转换为布尔值"""
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value != 0
    if isinstance(value, str):
        lower = value.strip().lower()
        return lower in ('是', '有', 'yes', 'true', '1', '√', '✓')
    return False


# ============ 数据读取适配器 ============

def read_national_drug_list(file_path: str) -> list[NationalDrugItem]:
    """读取医保目录（Excel 或 CSV）"""
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(f"医保目录文件不存在: {file_path}")

    if path.suffix.lower() in ('.xlsx', '.xls'):
        # Excel 格式
        workbook = openpyxl.load_workbook(file_path, data_only=True)
        sheet = workbook.active

        # 获取表头
        headers = [str(cell.value).strip() if cell.value else '' for cell in sheet[1]]

        drug_code_col = find_column(headers, ['药品编码', '编码', 'drug_code', 'code'])
        drug_name_col = find_column(headers, ['药品名称', '名称', 'drug_name', 'name'])
        specification_col = find_column(headers, ['规格', 'specification', 'spec'])
        usage_condition_col = find_column(headers, ['限定使用条件', '条件', 'usage_condition', 'condition'])
        double_channel_col = find_column(headers, ['双通道', '是否双通道', 'double_channel', 'is_double_channel'])
        payment_standard_col = find_column(headers, ['医保支付标准', '支付标准', 'payment_standard', 'price'])
        remark_col = find_column(headers, ['备注', 'remark', 'note'])

        if not drug_code_col or not drug_name_col:
            raise ValueError(f"未找到必需列：药品编码、药品名称。已找到的列：{', '.join(headers)}")

        items = []
        for row in sheet.iter_rows(min_row=2, values_only=True):
            row_dict = dict(zip(headers, row))

            drug_code = str(row_dict[drug_code_col]).strip() if row_dict.get(drug_code_col) else ''
            drug_name = str(row_dict[drug_name_col]).strip() if row_dict.get(drug_name_col) else ''

            if not drug_code or not drug_name:
                continue

            item = NationalDrugItem(
                drug_code=drug_code,
                drug_name=drug_name,
                is_double_channel=to_boolean(row_dict.get(double_channel_col)) if double_channel_col else False,
                specification=str(row_dict.get(specification_col)).strip() if row_dict.get(specification_col) else None,
                usage_condition=str(row_dict.get(usage_condition_col)).strip() if row_dict.get(usage_condition_col) else None,
                payment_standard=to_number(row_dict.get(payment_standard_col)) if payment_standard_col and row_dict.get(payment_standard_col) else None,
                remark=str(row_dict.get(remark_col)).strip() if row_dict.get(remark_col) else None
            )
            items.append(item)

    else:
        # CSV 格式
        df = pd.read_csv(file_path, dtype=str, keep_default_na=False)
        headers = df.columns.tolist()

        drug_code_col = find_column(headers, ['药品编码', '编码', 'drug_code', 'code'])
        drug_name_col = find_column(headers, ['药品名称', '名称', 'drug_name', 'name'])
        specification_col = find_column(headers, ['规格', 'specification', 'spec'])
        usage_condition_col = find_column(headers, ['限定使用条件', '条件', 'usage_condition', 'condition'])
        double_channel_col = find_column(headers, ['双通道', '是否双通道', 'double_channel', 'is_double_channel'])
        payment_standard_col = find_column(headers, ['医保支付标准', '支付标准', 'payment_standard', 'price'])
        remark_col = find_column(headers, ['备注', 'remark', 'note'])

        if not drug_code_col or not drug_name_col:
            raise ValueError(f"未找到必需列：药品编码、药品名称。已找到的列：{', '.join(headers)}")

        items = []
        for _, row in df.iterrows():
            drug_code = str(row[drug_code_col]).strip()
            drug_name = str(row[drug_name_col]).strip()

            if not drug_code or not drug_name:
                continue

            item = NationalDrugItem(
                drug_code=drug_code,
                drug_name=drug_name,
                is_double_channel=to_boolean(row.get(double_channel_col)) if double_channel_col and row.get(double_channel_col) else False,
                specification=str(row[specification_col]).strip() if specification_col and row[specification_col] else None,
                usage_condition=str(row[usage_condition_col]).strip() if usage_condition_col and row[usage_condition_col] else None,
                payment_standard=to_number(row[payment_standard_col]) if payment_standard_col and row[payment_standard_col] else None,
                remark=str(row[remark_col]).strip() if remark_col and row[remark_col] else None
            )
            items.append(item)

    return items


def read_pharmacy_stock(file_path: str) -> list[PharmacyStockItem]:
    """读取药房库存（CSV）"""
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(f"药房库存文件不存在: {file_path}")

    df = pd.read_csv(file_path, dtype=str, keep_default_na=False)
    headers = df.columns.tolist()

    hospital_code_col = find_column(headers, ['院内药品编码', '院内编码', '药品编码', '编码', 'hospital_code', 'code'])
    drug_name_col = find_column(headers, ['药品名称', '名称', 'drug_name', 'name'])
    quantity_col = find_column(headers, ['库存数量', '库存', 'quantity', 'qty', 'stock'])
    expiry_date_col = find_column(headers, ['有效期', 'expire_date', 'expDate', 'expiry'])
    unit_col = find_column(headers, ['单位', 'unit'])
    approval_number_col = find_column(headers, ['批准文号', 'approval_number', 'approvalNo'])

    if not hospital_code_col or not drug_name_col:
        raise ValueError(f"未找到必需列：院内药品编码、药品名称。已找到的列：{', '.join(headers)}")

    items = []
    for _, row in df.iterrows():
        hospital_code = str(row[hospital_code_col]).strip()
        drug_name = str(row[drug_name_col]).strip()

        if not hospital_code or not drug_name:
            continue

        item = PharmacyStockItem(
            hospital_code=hospital_code,
            drug_name=drug_name,
            quantity=to_number(row[quantity_col]) if quantity_col and row[quantity_col] else 0,
            expiry_date=str(row[expiry_date_col]).strip() if expiry_date_col and row[expiry_date_col] else None,
            unit=str(row[unit_col]).strip() if unit_col and row[unit_col] else None,
            approval_number=str(row[approval_number_col]).strip() if approval_number_col and row[approval_number_col] else None
        )
        items.append(item)

    return items


def read_prescriptions(file_path: str) -> list[PrescriptionItem]:
    """读取处方明细（JSON 或 CSV）"""
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(f"处方明细文件不存在: {file_path}")

    if path.suffix.lower() == '.json':
        # JSON 格式
        with open(file_path, 'r', encoding='utf-8') as f:
            data = json.load(f)

        if not isinstance(data, list):
            raise ValueError("JSON 文件内容必须是数组格式")

        items = []
        for row in data:
            prescription_id = str(row.get('处方ID') or row.get('prescription_id') or row.get('prescriptionId') or row.get('id') or '').strip()
            drug_code = str(row.get('药品编码') or row.get('drug_code') or row.get('drugCode') or row.get('code') or '').strip()

            if not prescription_id or not drug_code:
                continue

            item = PrescriptionItem(
                prescription_id=prescription_id,
                drug_code=drug_code,
                prescription_time=str(row.get('开方时间') or row.get('prescription_time') or row.get('prescriptionTime') or row.get('time') or row.get('date') or datetime.now().isoformat()),
                department=str(row.get('科室') or row.get('department') or row.get('dept') or '').strip() or None,
                doctor=str(row.get('医生') or row.get('doctor') or row.get('physician') or '').strip() or None,
                drug_name=str(row.get('药品名称') or row.get('drug_name') or row.get('drugName') or row.get('name') or '').strip() or None,
                usage=str(row.get('用法用量') or row.get('usage') or row.get('dosage') or row.get('frequency') or '').strip() or None,
                diagnosis=str(row.get('诊断') or row.get('diagnosis') or row.get('diag') or '').strip() or None,
                patient_id=str(row.get('患者ID') or row.get('patient_id') or row.get('patientId') or row.get('patient') or '').strip() or None
            )
            items.append(item)

    else:
        # CSV 格式
        df = pd.read_csv(file_path, dtype=str, keep_default_na=False)
        headers = df.columns.tolist()

        prescription_id_col = find_column(headers, ['处方ID', 'prescription_id', 'prescriptionId', 'id'])
        department_col = find_column(headers, ['科室', 'department', 'dept'])
        doctor_col = find_column(headers, ['医生', 'doctor', 'physician'])
        drug_code_col = find_column(headers, ['药品编码', 'drug_code', 'drugCode', 'code'])
        drug_name_col = find_column(headers, ['药品名称', 'drug_name', 'drugName', 'name'])
        usage_col = find_column(headers, ['用法用量', 'usage', 'dosage', 'frequency'])
        diagnosis_col = find_column(headers, ['诊断', 'diagnosis', 'diag'])
        prescription_time_col = find_column(headers, ['开方时间', 'prescription_time', 'prescriptionTime', 'time', 'date'])
        patient_id_col = find_column(headers, ['患者ID', 'patient_id', 'patientId', 'patient'])

        if not prescription_id_col or not drug_code_col:
            raise ValueError(f"未找到必需列：处方ID、药品编码。已找到的列：{', '.join(headers)}")

        items = []
        for _, row in df.iterrows():
            prescription_id = str(row[prescription_id_col]).strip()
            drug_code = str(row[drug_code_col]).strip()

            if not prescription_id or not drug_code:
                continue

            item = PrescriptionItem(
                prescription_id=prescription_id,
                drug_code=drug_code,
                prescription_time=str(row[prescription_time_col]).strip() if prescription_time_col and row[prescription_time_col] else datetime.now().isoformat(),
                department=str(row[department_col]).strip() if department_col and row[department_col] else None,
                doctor=str(row[doctor_col]).strip() if doctor_col and row[doctor_col] else None,
                drug_name=str(row[drug_name_col]).strip() if drug_name_col and row[drug_name_col] else None,
                usage=str(row[usage_col]).strip() if usage_col and row[usage_col] else None,
                diagnosis=str(row[diagnosis_col]).strip() if diagnosis_col and row[diagnosis_col] else None,
                patient_id=str(row[patient_id_col]).strip() if patient_id_col and row[patient_id_col] else None
            )
            items.append(item)

    return items


# ============ 编码映射 ============

class DrugCodeMapper:
    """药品编码映射服务"""

    def __init__(self):
        self.mappings = {}  # hospital_code -> national_code
        self.reverse_mappings = {}  # national_code -> hospital_code
        self.hospital_name_to_national = {}  # normalized_name -> NationalDrugItem

    def is_valid_national_drug_code(self, code: str) -> bool:
        """验证是否为有效的国谈药编码格式"""
        normalized = code.replace('-', '')
        if len(normalized) < 8 or len(normalized) > 20:
            return False
        has_number = bool(re.search(r'\d', normalized))
        has_letter = bool(re.search(r'[a-zA-Z]', normalized))
        return has_number and has_letter

    def normalize_string(self, s: str) -> str:
        """字符串归一化"""
        return (s.lower()
                .replace(' ', '')
                .replace('（', '(')
                .replace('）', ')')
                .replace('一-鿿', ''))  # 去除中文

    def build_mappings_from_data(self, national_drugs: list[NationalDrugItem],
                                  hospital_drugs: list[tuple[str, str]]):
        """从数据自动建立映射"""
        # 建立名称到国谈药的索引
        for drug in national_drugs:
            normalized = self.normalize_string(drug.drug_name)
            self.hospital_name_to_national[normalized] = drug

        for hospital_code, drug_name in hospital_drugs:
            if hospital_code in self.mappings:
                continue

            # 尝试直接匹配
            for drug in national_drugs:
                if drug.drug_code == hospital_code:
                    self.add_mapping(hospital_code, drug.drug_code, 'auto')
                    break
            else:
                # 尝试通过名称匹配
                if drug_name:
                    normalized = self.normalize_string(drug_name)
                    national_drug = self.hospital_name_to_national.get(normalized)
                    if national_drug:
                        self.add_mapping(hospital_code, national_drug.drug_code, 'auto')

    def add_mapping(self, hospital_code: str, national_code: str, source: str = 'manual'):
        """添加映射"""
        self.mappings[hospital_code] = national_code
        self.reverse_mappings[national_code] = hospital_code

    def lookup(self, hospital_code: str) -> tuple[Optional[str], str]:
        """查询映射：返回 (national_code, mapping_type)"""
        code = hospital_code.strip()

        if not code:
            return None, 'failed'

        # 查表映射
        if code in self.mappings:
            return self.mappings[code], 'mapped'

        # 直接透传
        if self.is_valid_national_drug_code(code):
            return code, 'direct'

        return None, 'failed'


# ============ 检测引擎 ============

class DetectionEngine:
    """核心检测引擎"""

    def __init__(self, prescription_days_threshold: int = 30):
        self.prescription_days_threshold = prescription_days_threshold
        self.code_mapper = DrugCodeMapper()

    def detect(self, drug_list_file: str, stock_file: str, prescription_file: str) -> dict:
        """执行检测"""
        start_time = datetime.now()

        # 1. 读取三路数据
        national_drugs = read_national_drug_list(drug_list_file)
        pharmacy_stock = read_pharmacy_stock(stock_file)
        prescriptions = read_prescriptions(prescription_file)

        # 2. 建立药品编码映射
        hospital_drugs = []
        for stock in pharmacy_stock:
            hospital_drugs.append((stock.hospital_code, stock.drug_name))
        for rx in prescriptions:
            hospital_drugs.append((rx.drug_code, rx.drug_name or ''))

        self.code_mapper.build_mappings_from_data(national_drugs, hospital_drugs)

        # 3. 获取近30天有处方的药品编码集合
        cutoff = datetime.now() - timedelta(days=self.prescription_days_threshold)
        recent_drug_codes = set()

        for rx in prescriptions:
            try:
                rx_time = datetime.fromisoformat(rx.prescription_time.replace('Z', '+00:00'))
                if rx_time.replace(tzinfo=None) >= cutoff:
                    recent_drug_codes.add(rx.drug_code)
            except:
                pass

        # 4. 执行三路 JOIN 并识别断裂
        gaps = self._identify_gaps(national_drugs, pharmacy_stock, recent_drug_codes)

        # 5. 按处方数量降序排序
        gaps.sort(key=lambda g: g.related_prescription_count, reverse=True)

        duration_ms = int((datetime.now() - start_time).total_seconds() * 1000)

        return {
            "gaps": [g.to_dict() for g in gaps],
            "summary": {
                "totalDrugs": len(national_drugs),
                "doubleChannelCount": sum(1 for d in national_drugs if d.is_double_channel),
                "gapCount": len(gaps),
                "totalPrescriptionCount": len(prescriptions)
            },
            "duration": duration_ms
        }

    def _identify_gaps(self, national_drugs: list[NationalDrugItem],
                       pharmacy_stock: list[PharmacyStockItem],
                       recent_drug_codes: set[str]) -> list[GapRecord]:
        """识别断裂组合"""
        gaps = []
        processed_codes = set()

        # 建立库存索引（按国谈药编码）
        stock_by_national_code = {}
        for stock in pharmacy_stock:
            national_code, _ = self.code_mapper.lookup(stock.hospital_code)
            if not national_code:
                national_code = stock.hospital_code

            if national_code not in stock_by_national_code:
                stock_by_national_code[national_code] = stock
            elif stock_by_national_code[national_code].quantity > 0 and stock.quantity == 0:
                stock_by_national_code[national_code] = stock

        # 建立处方计数索引（按国谈药编码）
        prescription_count_by_national_code = {}
        for drug_code in recent_drug_codes:
            national_code, _ = self.code_mapper.lookup(drug_code)
            if not national_code:
                national_code = drug_code

            prescription_count_by_national_code[national_code] = \
                prescription_count_by_national_code.get(national_code, 0) + 1

        # 遍历医保目录，识别断裂
        for drug in national_drugs:
            if not drug.is_double_channel:
                continue

            if drug.drug_code in processed_codes:
                continue

            stock = stock_by_national_code.get(drug.drug_code)
            stock_quantity = stock.quantity if stock else 0

            prescription_count = prescription_count_by_national_code.get(drug.drug_code, 0)

            # 识别断裂：「目录有双通道 + 库存为零 + 近30天有处方」
            if stock_quantity == 0 and prescription_count > 0:
                processed_codes.add(drug.drug_code)

                gap_record = GapRecord(
                    gap_id=f"gap_{drug.drug_code}_{int(datetime.now().timestamp())}",
                    drug_code=drug.drug_code,
                    drug_name=drug.drug_name,
                    gap_type='no_stock',
                    related_prescription_count=prescription_count,
                    stock_status=f"库存为零（最后记录：{stock.quantity}）" if stock else "库存中无记录",
                    detected_at=datetime.now().isoformat(),
                    national_drug=drug,
                    stock=stock,
                    suggestion='立即联系药房补充该药品库存；如短期无法补充，启动临时采购流程；通知相关科室和医生，避免影响患者用药'
                )
                gaps.append(gap_record)

        return gaps


# ============ CLI 入口 ============

def main():
    parser = argparse.ArgumentParser(
        description='国谈药双通道保障联动检测器 - Python CLI'
    )
    parser.add_argument('--drug-list', required=True, help='医保目录文件路径（Excel 或 CSV）')
    parser.add_argument('--stock', required=True, help='药房库存文件路径（CSV）')
    parser.add_argument('--prescription', required=True, help='处方明细文件路径（JSON 或 CSV）')
    parser.add_argument('--prescription-days', type=int, default=30,
                        help='近30天处方的天数阈值（默认：30）')

    args = parser.parse_args()

    try:
        engine = DetectionEngine(prescription_days_threshold=args.prescription_days)
        result = engine.detect(args.drug_list, args.stock, args.prescription)

        print(json.dumps(result, ensure_ascii=False, indent=2))

    except Exception as e:
        error_result = {
            "error": str(e),
            "type": type(e).__name__
        }
        print(json.dumps(error_result, ensure_ascii=False), file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()