import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

class CustomerPdfService {
  static String _fmtInr(dynamic v) {
    final n = (v is num ? v : num.tryParse(v?.toString() ?? '0') ?? 0).round();
    final s = n.abs().toString();
    if (s.length <= 3) return '${n < 0 ? '-' : ''}Rs.$s';
    final last3 = s.substring(s.length - 3);
    var rest = s.substring(0, s.length - 3);
    final parts = <String>[];
    while (rest.length > 2) {
      parts.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) parts.insert(0, rest);
    return '${n < 0 ? '-' : ''}Rs.${parts.join(',')},$last3';
  }

  static Future<void> sharePledgePrint({
    required Map<String, dynamic> loan,
    required Map<String, dynamic> customer,
    required Map<String, dynamic> company,
  }) async {
    final doc = pw.Document();
    final items = (loan['items'] as List?) ?? [];

    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(24),
        build: (context) => pw.Container(
          padding: const pw.EdgeInsets.all(16),
          decoration: pw.BoxDecoration(
            border: pw.Border.all(color: PdfColors.amber800, width: 1.5),
            borderRadius: pw.BorderRadius.circular(8),
          ),
          child: pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.start,
                    children: [
                      pw.Text(
                        (loan['company_name'] ??
                                company['company_name'] ??
                                'Pledge360 Gold Finance')
                            .toString()
                            .toUpperCase(),
                        style: pw.TextStyle(
                          fontSize: 16,
                          fontWeight: pw.FontWeight.bold,
                          color: PdfColors.indigo900,
                        ),
                      ),
                      pw.Text(
                        (loan['company_address'] ?? company['address'] ?? '')
                            .toString(),
                        style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700),
                      ),
                      if ((loan['company_phone'] ?? company['phone'] ?? '')
                          .toString()
                          .isNotEmpty)
                        pw.Text(
                          'Ph: ${loan['company_phone'] ?? company['phone']}',
                          style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700),
                        ),
                    ],
                  ),
                  pw.Container(
                    padding: const pw.EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    color: PdfColors.indigo900,
                    child: pw.Text(
                      'CUSTOMER COPY',
                      style: pw.TextStyle(
                        color: PdfColors.white,
                        fontSize: 9,
                        fontWeight: pw.FontWeight.bold,
                      ),
                    ),
                  ),
                ],
              ),
              pw.Divider(color: PdfColors.amber800, height: 18),
              pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  _pdfMeta('PLEDGE / PACKET NO', loan['pledge_no']?.toString() ?? '-'),
                  _pdfMeta('PLEDGE DATE', loan['disbursement_date']?.toString() ?? '-'),
                  _pdfMeta('DUE DATE', loan['due_date']?.toString() ?? '-'),
                  _pdfMeta('SAFE CUSTODY', loan['vault_location']?.toString() ?? 'Vault-A'),
                ],
              ),
              pw.SizedBox(height: 12),
              pw.Container(
                padding: const pw.EdgeInsets.all(10),
                color: PdfColors.grey100,
                child: pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text(
                      'BORROWER: ${customer['full_name'] ?? '-'} (${customer['customer_code'] ?? '-'})',
                      style: pw.TextStyle(fontSize: 10.5, fontWeight: pw.FontWeight.bold),
                    ),
                    pw.SizedBox(height: 3),
                    pw.Text(
                      'Mobile: ${customer['phone'] ?? '-'}  |  Address: ${customer['address'] ?? '-'}, ${customer['city'] ?? ''}',
                      style: const pw.TextStyle(fontSize: 9.5),
                    ),
                  ],
                ),
              ),
              pw.SizedBox(height: 12),
              pw.Text(
                'PLEDGED GOLD ORNAMENTS',
                style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
              ),
              pw.SizedBox(height: 6),
              pw.TableHelper.fromTextArray(
                headerStyle: pw.TextStyle(fontSize: 9, fontWeight: pw.FontWeight.bold),
                cellStyle: const pw.TextStyle(fontSize: 9),
                headers: ['S.No', 'Ornament Description', 'Gross (g)', 'Net (g)', 'Purity'],
                data: items.isEmpty
                    ? [
                        [
                          '1',
                          loan['item_summary']?.toString() ?? 'Gold Ornaments',
                          (loan['gross_weight'] ?? 0).toString(),
                          (loan['net_weight'] ?? 0).toString(),
                          loan['purity_karat']?.toString() ?? '22K (916)',
                        ]
                      ]
                    : List.generate(items.length, (i) {
                        final it = (items[i] as Map).cast<String, dynamic>();
                        return [
                          '${i + 1}',
                          (it['item_name'] ?? it['description'] ?? 'Gold Ornament').toString(),
                          (it['gross_weight_grams'] ?? it['gross_weight'] ?? 0).toString(),
                          (it['net_weight_grams'] ?? it['net_weight'] ?? 0).toString(),
                          (it['purity'] ?? loan['purity_karat'] ?? '22K').toString(),
                        ];
                      }),
              ),
              pw.SizedBox(height: 14),
              pw.Container(
                padding: const pw.EdgeInsets.all(10),
                decoration: pw.BoxDecoration(
                  color: PdfColors.amber50,
                  border: pw.Border.all(color: PdfColors.amber300),
                ),
                child: pw.Column(
                  children: [
                    _pdfRow('Scheme', '${loan['scheme_name'] ?? 'Standard'} (${loan['interest_rate_monthly'] ?? 1.5}%/mo)'),
                    _pdfRow('Sanctioned Loan', _fmtInr(loan['loan_amount'])),
                    _pdfRow('Current Principal Balance', _fmtInr(loan['current_principal_balance'])),
                    _pdfRow('Accrued Interest Due', _fmtInr(loan['interest_due'])),
                    pw.Divider(),
                    _pdfRow('Full Settlement Today', _fmtInr(loan['settlement_amount']), bold: true),
                  ],
                ),
              ),
              pw.SizedBox(height: 24),
              pw.Text(
                '1. The borrower affirms unencumbered legal ownership of all pledged jewellery.\n'
                '2. Interest and repayment will be settled according to the selected scheme and terms.',
                style: const pw.TextStyle(fontSize: 8.5, color: PdfColors.grey700),
              ),
              pw.SizedBox(height: 28),
              pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  pw.Text('_______________________\nBorrower Signature', style: const pw.TextStyle(fontSize: 9)),
                  pw.Text('_______________________\nAuthorized Signatory', style: const pw.TextStyle(fontSize: 9)),
                ],
              ),
            ],
          ),
        ),
      ),
    );

    await Printing.sharePdf(
      bytes: await doc.save(),
      filename: 'Pledge_${loan['pledge_no'] ?? 'Ticket'}.pdf',
    );
  }

  static Future<void> shareReceiptPdf({
    required Map<String, dynamic> receipt,
    required Map<String, dynamic> company,
  }) async {
    final doc = pw.Document();
    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a5,
        margin: const pw.EdgeInsets.all(20),
        build: (context) => pw.Container(
          padding: const pw.EdgeInsets.all(16),
          decoration: pw.BoxDecoration(
            border: pw.Border.all(color: PdfColors.green700, width: 1.5),
            borderRadius: pw.BorderRadius.circular(8),
          ),
          child: pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Text(
                (company['company_name'] ?? 'Pledge360 Gold Finance').toString().toUpperCase(),
                style: pw.TextStyle(
                  fontSize: 14,
                  fontWeight: pw.FontWeight.bold,
                  color: PdfColors.indigo900,
                ),
              ),
              pw.Text(
                'OFFICIAL PAYMENT RECEIPT',
                style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold, color: PdfColors.green700),
              ),
              pw.Divider(height: 16),
              _pdfRow('Receipt No', (receipt['receipt_no'] ?? '-').toString()),
              _pdfRow('Pledge No', (receipt['pledge_no'] ?? '-').toString()),
              _pdfRow('Payment Date', (receipt['payment_date'] ?? '-').toString()),
              _pdfRow('Payment Type', (receipt['payment_type'] ?? '-').toString()),
              _pdfRow('Mode', (receipt['payment_mode'] ?? 'UPI').toString().toUpperCase()),
              if ((receipt['transaction_ref'] ?? '').toString().isNotEmpty)
                _pdfRow('UPI / Ref', receipt['transaction_ref'].toString()),
              pw.Divider(),
              _pdfRow('Interest Paid', _fmtInr(receipt['interest_paid'])),
              _pdfRow('Principal Paid', _fmtInr(receipt['principal_paid'])),
              _pdfRow('Total Paid', _fmtInr(receipt['total_paid'] ?? receipt['amount_paid']), bold: true),
              _pdfRow('Remaining Balance', _fmtInr(receipt['remaining_balance'])),
            ],
          ),
        ),
      ),
    );

    await Printing.sharePdf(
      bytes: await doc.save(),
      filename: 'Receipt_${receipt['receipt_no'] ?? 'Payment'}.pdf',
    );
  }

  static pw.Widget _pdfMeta(String label, String value) {
    return pw.Column(
      crossAxisAlignment: pw.CrossAxisAlignment.start,
      children: [
        pw.Text(label, style: const pw.TextStyle(fontSize: 7.5, color: PdfColors.grey600)),
        pw.Text(value, style: pw.TextStyle(fontSize: 9.5, fontWeight: pw.FontWeight.bold)),
      ],
    );
  }

  static pw.Widget _pdfRow(String k, String v, {bool bold = false}) {
    final style = pw.TextStyle(
      fontSize: bold ? 10.5 : 9.5,
      fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
    );
    return pw.Padding(
      padding: const pw.EdgeInsets.symmetric(vertical: 2.5),
      child: pw.Row(
        mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
        children: [
          pw.Text(k, style: style),
          pw.Text(v, style: style),
        ],
      ),
    );
  }
}
