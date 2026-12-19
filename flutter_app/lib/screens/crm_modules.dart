import 'package:flutter/material.dart';
import '../services/api_service.dart';

class NewPledgeSheet extends StatefulWidget {
  final ApiService api;
  final List<Map<String, dynamic>> customers;
  final Map<String, dynamic> rates;
  final String Function(dynamic) formatInr;
  final VoidCallback onSaved;

  const NewPledgeSheet({
    super.key,
    required this.api,
    required this.customers,
    required this.rates,
    required this.formatInr,
    required this.onSaved,
  });

  @override
  State<NewPledgeSheet> createState() => _NewPledgeSheetState();
}

class _NewPledgeSheetState extends State<NewPledgeSheet> {
  List<Map<String, dynamic>> _schemes = [];
  List<Map<String, dynamic>> _locations = [];
  List<Map<String, dynamic>> _jewels = [];
  bool _loadingMeta = true;
  bool _saving = false;
  String? _error;

  dynamic _customerId;
  dynamic _schemeId;
  dynamic _locationId;
  String _jewelName = '22K Gold Ornament';
  String _purity = '22K';
  String _payMode = 'cash';

  final _grossCtrl = TextEditingController(text: '10');
  final _stoneCtrl = TextEditingController(text: '0');
  final _loanCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    if (widget.customers.isNotEmpty) {
      _customerId = widget.customers.first['id'];
    }
    _loadMeta();
  }

  @override
  void dispose() {
    _grossCtrl.dispose();
    _stoneCtrl.dispose();
    _loanCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadMeta() async {
    final res = await Future.wait([
      widget.api.getSchemes(),
      widget.api.getLocations(),
      widget.api.getJewels(),
    ]);
    if (!mounted) return;
    setState(() {
      _schemes = res[0];
      _locations = res[1];
      _jewels = res[2];
      if (_schemes.isNotEmpty) _schemeId = _schemes.first['id'];
      if (_locations.isNotEmpty) _locationId = _locations.first['id'];
      if (_jewels.isNotEmpty) {
        _jewelName = (_jewels.first['item_name'] ?? _jewels.first['name'] ?? 'Gold Ornament').toString();
      }
      _loadingMeta = false;
      _recalcDefaultLoan();
    });
  }

  double get _ratePerG {
    if (_purity == '24K') return double.tryParse((widget.rates['rate24k'] ?? 7850).toString()) ?? 7850;
    if (_purity == '18K') return double.tryParse((widget.rates['rate18k'] ?? 5890).toString()) ?? 5890;
    return double.tryParse((widget.rates['rate22k'] ?? 7200).toString()) ?? 7200;
  }

  double get _netWt {
    final g = double.tryParse(_grossCtrl.text.trim()) ?? 0;
    final s = double.tryParse(_stoneCtrl.text.trim()) ?? 0;
    return (g - s).clamp(0, 100000);
  }

  void _recalcDefaultLoan() {
    final eligible = (_netWt * _ratePerG * 0.75).round();
    if (eligible > 0) {
      _loanCtrl.text = eligible.toString();
    }
  }

  Future<void> _submit() async {
    final loanAmt = double.tryParse(_loanCtrl.text.trim()) ?? 0;
    final gross = double.tryParse(_grossCtrl.text.trim()) ?? 0;
    final stone = double.tryParse(_stoneCtrl.text.trim()) ?? 0;
    if (_customerId == null || _schemeId == null || _netWt <= 0 || loanAmt <= 0) {
      setState(() => _error = 'Select customer, scheme, valid gold weight (> 0g), and loan amount.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.api.createPledge({
        'customer_id': _customerId,
        'scheme_id': _schemeId,
        'location_id': _locationId ?? 1,
        'loan_amount': loanAmt,
        'gross_weight': gross,
        'stone_weight': stone,
        'net_weight': _netWt,
        'purity_karat': _purity,
        'market_rate_per_gram': _ratePerG,
        'market_valuation': (_netWt * _ratePerG).round(),
        'ltv_percent': 75,
        'payment_mode': _payMode,
        'items': [
          {
            'item_name': _jewelName,
            'qty': 1,
            'gross_weight': gross,
            'stone_weight': stone,
            'net_weight': _netWt,
            'purity': _purity,
            'damage_condition': 'Good Condition',
          }
        ],
      });
      if (mounted) Navigator.pop(context);
      widget.onSaved();
    } catch (e) {
      setState(() {
        _saving = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: _loadingMeta
          ? const SizedBox(
              height: 180,
              child: Center(child: CircularProgressIndicator(color: Color(0xFFB8934A))),
            )
          : SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text('New Gold Loan Pledge', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 12),
                  if (_error != null)
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEF2F2),
                        border: Border.all(color: const Color(0xFFFECACA)),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12, fontWeight: FontWeight.w600)),
                    ),
                  DropdownButtonFormField<dynamic>(
                    initialValue: _customerId,
                    decoration: const InputDecoration(labelText: 'Borrower / Customer *', border: OutlineInputBorder()),
                    items: widget.customers
                        .map((c) => DropdownMenuItem(
                              value: c['id'],
                              child: Text('${c['full_name']} (${c['customer_code']})', overflow: TextOverflow.ellipsis),
                            ))
                        .toList(),
                    onChanged: (v) => setState(() => _customerId = v),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<dynamic>(
                    initialValue: _schemeId,
                    decoration: const InputDecoration(labelText: 'Interest Scheme *', border: OutlineInputBorder()),
                    items: _schemes
                        .map((s) => DropdownMenuItem(
                              value: s['id'],
                              child: Text('${s['scheme_name']} (${s['interest_rate_monthly']}%/mo)', overflow: TextOverflow.ellipsis),
                            ))
                        .toList(),
                    onChanged: (v) => setState(() => _schemeId = v),
                  ),
                  const SizedBox(height: 10),
                  if (_jewels.isNotEmpty)
                    DropdownButtonFormField<String>(
                      initialValue: _jewelName,
                      decoration: const InputDecoration(labelText: 'Ornament Type', border: OutlineInputBorder()),
                      items: _jewels
                          .map((j) {
                            final name = (j['item_name'] ?? j['name'] ?? 'Gold Item').toString();
                            return DropdownMenuItem(value: name, child: Text(name, overflow: TextOverflow.ellipsis));
                          })
                          .toList(),
                      onChanged: (v) => setState(() => _jewelName = v ?? _jewelName),
                    ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _grossCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          onChanged: (_) => setState(_recalcDefaultLoan),
                          decoration: const InputDecoration(labelText: 'Gross Wt (g) *', border: OutlineInputBorder()),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: _stoneCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          onChanged: (_) => setState(_recalcDefaultLoan),
                          decoration: const InputDecoration(labelText: 'Stone Wt (g)', border: OutlineInputBorder()),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: '22K', label: Text('22K')),
                      ButtonSegment(value: '24K', label: Text('24K')),
                      ButtonSegment(value: '18K', label: Text('18K')),
                    ],
                    selected: {_purity},
                    onSelectionChanged: (v) => setState(() {
                      _purity = v.first;
                      _recalcDefaultLoan();
                    }),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Net Wt: ${_netWt.toStringAsFixed(2)}g • Valuation: ${widget.formatInr((_netWt * _ratePerG).round())}',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFF9A742E)),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _loanCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Sanctioned Loan Amount (₹) *', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: _payMode,
                    decoration: const InputDecoration(labelText: 'Disbursement Mode', border: OutlineInputBorder()),
                    items: const [
                      DropdownMenuItem(value: 'cash', child: Text('CASH')),
                      DropdownMenuItem(value: 'upi', child: Text('UPI')),
                      DropdownMenuItem(value: 'bank', child: Text('BANK TRANSFER')),
                    ],
                    onChanged: (v) => setState(() => _payMode = v ?? 'cash'),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: _saving ? null : _submit,
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFFB8934A),
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: Text(_saving ? 'Creating Pledge...' : 'Create & Disburse Pledge'),
                  ),
                ],
              ),
            ),
    );
  }
}

class CreateRepledgeSheet extends StatefulWidget {
  final ApiService api;
  final List<Map<String, dynamic>> pledges;
  final VoidCallback onSaved;

  const CreateRepledgeSheet({
    super.key,
    required this.api,
    required this.pledges,
    required this.onSaved,
  });

  @override
  State<CreateRepledgeSheet> createState() => _CreateRepledgeSheetState();
}

class _CreateRepledgeSheetState extends State<CreateRepledgeSheet> {
  List<Map<String, dynamic>> _associates = [];
  bool _loading = true;
  bool _saving = false;
  String? _error;

  dynamic _pledgeId;
  dynamic _associateId;
  final _amtCtrl = TextEditingController();
  final _rateCtrl = TextEditingController(text: '8.5');
  final _refCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    final active = widget.pledges.where((p) => p['status'] == 'active').toList();
    if (active.isNotEmpty) _pledgeId = active.first['id'];
    _load();
  }

  @override
  void dispose() {
    _amtCtrl.dispose();
    _rateCtrl.dispose();
    _refCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final list = await widget.api.getAssociates();
    if (!mounted) return;
    setState(() {
      _associates = list;
      if (list.isNotEmpty) {
        _associateId = list.first['id'];
        _rateCtrl.text = (list.first['base_interest_rate_pa'] ?? 8.5).toString();
      }
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final activePledges = widget.pledges.where((p) => p['status'] == 'active').toList();

    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: _loading
          ? const SizedBox(height: 160, child: Center(child: CircularProgressIndicator()))
          : SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text('Repledge Pawn Packet to Bank', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 12),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12, fontWeight: FontWeight.w600)),
                    ),
                  if (activePledges.isEmpty)
                    const Text('No active vault packets available to repledge.')
                  else ...[
                    DropdownButtonFormField<dynamic>(
                      initialValue: _pledgeId,
                      decoration: const InputDecoration(labelText: 'Active Vault Packet *', border: OutlineInputBorder()),
                      items: activePledges
                          .map((p) => DropdownMenuItem(
                                value: p['id'],
                                child: Text('${p['pledge_no']} • ${p['customer_name']}', overflow: TextOverflow.ellipsis),
                              ))
                          .toList(),
                      onChanged: (v) => setState(() => _pledgeId = v),
                    ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<dynamic>(
                      initialValue: _associateId,
                      decoration: const InputDecoration(labelText: 'Associate Bank *', border: OutlineInputBorder()),
                      items: _associates
                          .map((a) => DropdownMenuItem(
                                value: a['id'],
                                child: Text('${a['name']} (${a['base_interest_rate_pa']}% p.a.)', overflow: TextOverflow.ellipsis),
                              ))
                          .toList(),
                      onChanged: (v) => setState(() => _associateId = v),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _amtCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Bank Sanction Amount (₹) *', border: OutlineInputBorder()),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _rateCtrl,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(labelText: 'Bank Rate (% p.a.) *', border: OutlineInputBorder()),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _refCtrl,
                      decoration: const InputDecoration(labelText: 'Bank Loan Ref No *', border: OutlineInputBorder()),
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: _saving
                          ? null
                          : () async {
                              final amt = double.tryParse(_amtCtrl.text.trim()) ?? 0;
                              if (_pledgeId == null || _associateId == null || amt <= 0 || _refCtrl.text.trim().isEmpty) {
                                setState(() => _error = 'Fill all required bank repledge fields.');
                                return;
                              }
                              setState(() {
                                _saving = true;
                                _error = null;
                              });
                              try {
                                await widget.api.createRepledge({
                                  'pledge_id': _pledgeId,
                                  'associate_id': _associateId,
                                  'bank_loan_amount': amt,
                                  'bank_interest_rate_pa': double.tryParse(_rateCtrl.text.trim()) ?? 8.5,
                                  'bank_loan_ref_no': _refCtrl.text.trim(),
                                  'payment_mode': 'bank',
                                });
                                if (context.mounted) Navigator.pop(context);
                                widget.onSaved();
                              } catch (e) {
                                setState(() {
                                  _saving = false;
                                  _error = e.toString().replaceFirst('Exception: ', '');
                                });
                              }
                            },
                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFF1D4ED8), padding: const EdgeInsets.symmetric(vertical: 14)),
                      child: Text(_saving ? 'Saving...' : 'Confirm Bank Repledge'),
                    ),
                  ],
                ],
              ),
            ),
    );
  }
}

class BillingRegisterScreen extends StatefulWidget {
  final ApiService api;
  final String Function(dynamic) formatInr;

  const BillingRegisterScreen({super.key, required this.api, required this.formatInr});

  @override
  State<BillingRegisterScreen> createState() => _BillingRegisterScreenState();
}

class _BillingRegisterScreenState extends State<BillingRegisterScreen> {
  List<Map<String, dynamic>> _bills = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final data = await widget.api.getRepayments();
    if (!mounted) return;
    setState(() {
      _bills = data;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Billing & Receipts Register')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: _bills.length,
                itemBuilder: (ctx, i) {
                  final b = _bills[i];
                  return Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      title: Text('${b['receipt_no'] ?? b['bill_no'] ?? 'RCPT'} • ${b['pledge_no'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                      subtitle: Text('${b['customer_name'] ?? ''} • ${(b['payment_mode'] ?? 'cash').toString().toUpperCase()} • ${b['payment_date'] ?? ''}', style: const TextStyle(fontSize: 12)),
                      trailing: Text(widget.formatInr(b['total_paid'] ?? b['amount_paid'] ?? 0), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: Color(0xFF059669))),
                    ),
                  );
                },
              ),
            ),
    );
  }
}

class AccountsDayBookScreen extends StatefulWidget {
  final ApiService api;
  final String Function(dynamic) formatInr;

  const AccountsDayBookScreen({super.key, required this.api, required this.formatInr});

  @override
  State<AccountsDayBookScreen> createState() => _AccountsDayBookScreenState();
}

class _AccountsDayBookScreenState extends State<AccountsDayBookScreen> {
  List<Map<String, dynamic>> _vouchers = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final data = await widget.api.getAccounts();
    if (!mounted) return;
    final list = (data['vouchers'] as List?)?.whereType<Map<String, dynamic>>().toList() ?? [];
    setState(() {
      _vouchers = list;
      _loading = false;
    });
  }

  void _openAddVoucher() {
    final descCtrl = TextEditingController();
    final amtCtrl = TextEditingController();
    String type = 'expense';
    String mode = 'cash';
    bool saving = false;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(left: 20, right: 20, top: 20, bottom: MediaQuery.of(ctx).viewInsets.bottom + 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('New Account Voucher', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: type,
                decoration: const InputDecoration(labelText: 'Voucher Type', border: OutlineInputBorder()),
                items: const [
                  DropdownMenuItem(value: 'expense', child: Text('EXPENSE')),
                  DropdownMenuItem(value: 'receipt', child: Text('RECEIPT')),
                  DropdownMenuItem(value: 'contra', child: Text('CONTRA')),
                ],
                onChanged: (v) => setModalState(() => type = v ?? 'expense'),
              ),
              const SizedBox(height: 10),
              TextField(controller: amtCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (₹) *', border: OutlineInputBorder())),
              const SizedBox(height: 10),
              TextField(controller: descCtrl, decoration: const InputDecoration(labelText: 'Narration / Particulars *', border: OutlineInputBorder())),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: mode,
                decoration: const InputDecoration(labelText: 'Payment Mode', border: OutlineInputBorder()),
                items: const [
                  DropdownMenuItem(value: 'cash', child: Text('CASH')),
                  DropdownMenuItem(value: 'bank', child: Text('BANK')),
                  DropdownMenuItem(value: 'upi', child: Text('UPI')),
                ],
                onChanged: (v) => setModalState(() => mode = v ?? 'cash'),
              ),
              const SizedBox(height: 14),
              FilledButton(
                onPressed: saving
                    ? null
                    : () async {
                        final amt = double.tryParse(amtCtrl.text.trim()) ?? 0;
                        if (amt <= 0 || descCtrl.text.trim().isEmpty) return;
                        setModalState(() => saving = true);
                        try {
                          await widget.api.createVoucher({
                            'voucher_type': type,
                            'amount': amt,
                            'narration': descCtrl.text.trim(),
                            'payment_mode': mode,
                          });
                          if (ctx.mounted) Navigator.pop(ctx);
                          _load();
                        } catch (_) {
                          setModalState(() => saving = false);
                        }
                      },
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFFB8934A), padding: const EdgeInsets.symmetric(vertical: 14)),
                child: Text(saving ? 'Saving...' : 'Save Voucher'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Accounts & Day Book')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openAddVoucher,
        backgroundColor: const Color(0xFFB8934A),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add),
        label: const Text('Voucher'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: _vouchers.length,
                itemBuilder: (ctx, i) {
                  final v = _vouchers[i];
                  return Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      title: Text('${v['voucher_no'] ?? 'VCH'} • ${(v['voucher_type'] ?? '').toString().toUpperCase()}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                      subtitle: Text('${v['narration'] ?? v['particulars'] ?? ''} • ${(v['payment_mode'] ?? 'cash').toString().toUpperCase()}', style: const TextStyle(fontSize: 12)),
                      trailing: Text(widget.formatInr(v['amount'] ?? 0), style: const TextStyle(fontWeight: FontWeight.w800)),
                    ),
                  );
                },
              ),
            ),
    );
  }
}

class ActionPendingScreen extends StatelessWidget {
  final List<Map<String, dynamic>> pledges;
  final String Function(dynamic) formatInr;
  final void Function(Map<String, dynamic>) onOpenPledge;

  const ActionPendingScreen({
    super.key,
    required this.pledges,
    required this.formatInr,
    required this.onOpenPledge,
  });

  @override
  Widget build(BuildContext context) {
    final today = DateTime.now().toIso8601String().split('T').first;
    final attention = pledges.where((p) {
      if (p['status'] == 'closed' || p['status'] == 'cancelled') return false;
      final due = (p['due_date'] ?? '').toString();
      return p['status'] == 'overdue' || (due.isNotEmpty && due.compareTo(today) <= 0);
    }).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Action List & Pending')),
      body: attention.isEmpty
          ? const Center(child: Text('No overdue or due-today packets.'))
          : ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: attention.length,
              itemBuilder: (ctx, i) {
                final p = attention[i];
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    onTap: () {
                      Navigator.pop(ctx);
                      onOpenPledge(p);
                    },
                    title: Text('${p['pledge_no']} • ${p['customer_name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('Due: ${p['due_date'] ?? 'N/A'} • ${p['customer_phone'] ?? ''}'),
                    trailing: Text(formatInr(p['current_principal_balance'] ?? p['loan_amount']), style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFFDC2626))),
                  ),
                );
              },
            ),
    );
  }
}

class MastersScreen extends StatefulWidget {
  final ApiService api;
  const MastersScreen({super.key, required this.api});

  @override
  State<MastersScreen> createState() => _MastersScreenState();
}

class _MastersScreenState extends State<MastersScreen> {
  List<Map<String, dynamic>> _branches = [];
  List<Map<String, dynamic>> _schemes = [];
  List<Map<String, dynamic>> _associates = [];
  List<Map<String, dynamic>> _jewels = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final res = await Future.wait([
      widget.api.getBranches(),
      widget.api.getSchemes(),
      widget.api.getAssociates(),
      widget.api.getJewels(),
    ]);
    if (!mounted) return;
    setState(() {
      _branches = res[0];
      _schemes = res[1];
      _associates = res[2];
      _jewels = res[3];
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 4,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Masters Directory'),
          bottom: const TabBar(
            isScrollable: true,
            tabs: [
              Tab(text: 'Branches'),
              Tab(text: 'Schemes'),
              Tab(text: 'Banks'),
              Tab(text: 'Jewels'),
            ],
          ),
        ),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : TabBarView(
                children: [
                  _SimpleMasterList(items: _branches, titleKey: 'company_name', subKey: 'city'),
                  _SimpleMasterList(items: _schemes, titleKey: 'scheme_name', subKey: 'scheme_code'),
                  _SimpleMasterList(items: _associates, titleKey: 'name', subKey: 'ifsc_code'),
                  _SimpleMasterList(items: _jewels, titleKey: 'item_name', subKey: 'category'),
                ],
              ),
      ),
    );
  }
}

class _SimpleMasterList extends StatelessWidget {
  final List<Map<String, dynamic>> items;
  final String titleKey;
  final String subKey;

  const _SimpleMasterList({required this.items, required this.titleKey, required this.subKey});

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      itemBuilder: (ctx, i) {
        final item = items[i];
        return Card(
          margin: const EdgeInsets.only(bottom: 8),
          child: ListTile(
            title: Text((item[titleKey] ?? item['name'] ?? 'Item').toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text((item[subKey] ?? '').toString()),
          ),
        );
      },
    );
  }
}

class StaffDirectoryScreen extends StatefulWidget {
  final ApiService api;
  const StaffDirectoryScreen({super.key, required this.api});

  @override
  State<StaffDirectoryScreen> createState() => _StaffDirectoryScreenState();
}

class _StaffDirectoryScreenState extends State<StaffDirectoryScreen> {
  List<Map<String, dynamic>> _staff = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    widget.api.getStaff().then((list) {
      if (mounted) setState(() { _staff = list; _loading = false; });
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Staff & Roles')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _staff.length,
              itemBuilder: (ctx, i) {
                final s = _staff[i];
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    title: Text('${s['full_name'] ?? ''} (${s['username'] ?? ''})', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('${s['role'] ?? ''} • ${s['staff_code'] ?? ''}'),
                  ),
                );
              },
            ),
    );
  }
}

class EditGoldRatesSheet extends StatefulWidget {
  final ApiService api;
  final Map<String, dynamic> rates;
  final VoidCallback onSaved;

  const EditGoldRatesSheet({super.key, required this.api, required this.rates, required this.onSaved});

  @override
  State<EditGoldRatesSheet> createState() => _EditGoldRatesSheetState();
}

class _EditGoldRatesSheetState extends State<EditGoldRatesSheet> {
  late final TextEditingController _r24;
  late final TextEditingController _r22;
  late final TextEditingController _r18;
  late final TextEditingController _silver;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _r24 = TextEditingController(text: (widget.rates['rate24k'] ?? 7850).toString());
    _r22 = TextEditingController(text: (widget.rates['rate22k'] ?? 7200).toString());
    _r18 = TextEditingController(text: (widget.rates['rate18k'] ?? 5890).toString());
    _silver = TextEditingController(text: (widget.rates['silverRate10g'] ?? 960).toString());
  }

  @override
  void dispose() {
    _r24.dispose();
    _r22.dispose();
    _r18.dispose();
    _silver.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(left: 20, right: 20, top: 20, bottom: MediaQuery.of(context).viewInsets.bottom + 20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Sync Live Bullion Rates', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          const SizedBox(height: 12),
          TextField(controller: _r22, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: '22K Gold (₹/g)', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          TextField(controller: _r24, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: '24K Gold (₹/g)', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          TextField(controller: _r18, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: '18K Gold (₹/g)', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          TextField(controller: _silver, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Silver (₹/10g)', border: OutlineInputBorder())),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: _saving
                ? null
                : () async {
                    setState(() => _saving = true);
                    try {
                      await widget.api.updateGoldRates({
                        'rate24k': num.tryParse(_r24.text.trim()) ?? 7850,
                        'rate22k': num.tryParse(_r22.text.trim()) ?? 7200,
                        'rate18k': num.tryParse(_r18.text.trim()) ?? 5890,
                        'silverRate10g': num.tryParse(_silver.text.trim()) ?? 960,
                      });
                      if (context.mounted) Navigator.pop(context);
                      widget.onSaved();
                    } catch (e) {
                      setState(() => _saving = false);
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
                      }
                    }
                  },
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFFB8934A), padding: const EdgeInsets.symmetric(vertical: 14)),
            child: Text(_saving ? 'Syncing...' : 'Update Live Rates'),
          ),
        ],
      ),
    );
  }
}
