import 'package:flutter/material.dart';
import 'services/api_service.dart';
import 'screens/crm_modules.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MRT GoldApp());
}

class MRT GoldApp extends StatelessWidget {
  const MRT GoldApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'MRT Gold',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFB8934A),
          surface: const Color(0xFFF1F5F9),
        ),
        scaffoldBackgroundColor: const Color(0xFFF1F5F9),
        appBarTheme: const AppBarTheme(
          backgroundColor: Colors.white,
          foregroundColor: Color(0xFF0F172A),
          elevation: 0,
          scrolledUnderElevation: 1,
          surfaceTintColor: Colors.transparent,
        ),
        cardTheme: CardThemeData(
          color: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: Color(0xFFE2E8F0)),
          ),
        ),
      ),
      home: const RootGate(),
    );
  }
}

class RootGate extends StatefulWidget {
  const RootGate({super.key});

  @override
  State<RootGate> createState() => _RootGateState();
}

class _RootGateState extends State<RootGate> {
  final ApiService _api = ApiService();
  bool _checking = true;
  Map<String, dynamic>? _user;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await _api.init();
    if (_api.token != null && _api.token!.isNotEmpty) {
      final me = await _api.fetchMe();
      if (mounted) {
        setState(() {
          _user = me;
          _checking = false;
        });
      }
      return;
    }
    if (mounted) {
      setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_checking) {
      return Scaffold(
        backgroundColor: const Color(0xFFF1F5F9),
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFFFDE68A), Color(0xFFB8934A)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(18),
                ),
                child: const Icon(
                  Icons.toll_outlined,
                  color: Color(0xFF0F172A),
                  size: 32,
                ),
              ),
              const SizedBox(height: 16),
              const Text(
                'MRT GOLD',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.5,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Verifying MRT Gold Session...',
                style: TextStyle(
                  fontSize: 12,
                  color: Color(0xFF64748B),
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 16),
              const SizedBox(
                width: 140,
                child: LinearProgressIndicator(
                  minHeight: 4,
                  color: Color(0xFFB8934A),
                  backgroundColor: Color(0xFFE2E8F0),
                ),
              ),
            ],
          ),
        ),
      );
    }

    if (_user == null) {
      return LoginScreen(
        api: _api,
        onLoginSuccess: (user) => setState(() => _user = user),
      );
    }

    return MainShell(
      api: _api,
      user: _user!,
      onLogout: () async {
        await _api.logout();
        if (mounted) setState(() => _user = null);
      },
    );
  }
}

class LoginScreen extends StatefulWidget {
  final ApiService api;
  final void Function(Map<String, dynamic> user) onLoginSuccess;

  const LoginScreen({
    super.key,
    required this.api,
    required this.onLoginSuccess,
  });

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _userCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  bool _obscure = true;
  bool _loading = false;
  int? _branchId = 1;
  String? _error;

  static const List<Map<String, dynamic>> _branches = [
    {'id': 1, 'name': 'T. Nagar Main Branch (LOC-TNG-01)'},
    {'id': 2, 'name': 'Anna Nagar Vault Hub (LOC-ANN-02)'},
    {'id': 3, 'name': 'Tambaram Gateway Branch (LOC-TBM-03)'},
  ];

  @override
  void dispose() {
    _userCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_userCtrl.text.trim().isEmpty || _passCtrl.text.isEmpty) {
      setState(() => _error = 'Please enter username and password.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await widget.api.login(
        username: _userCtrl.text.trim(),
        password: _passCtrl.text,
        branchId: _branchId,
      );
      if (res['user'] is Map<String, dynamic>) {
        widget.onLoginSuccess(res['user'] as Map<String, dynamic>);
      }
    } catch (e) {
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 420),
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(24),
                boxShadow: const [
                  BoxShadow(
                    color: Colors.black26,
                    blurRadius: 24,
                    offset: Offset(0, 12),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [Color(0xFFFDE68A), Color(0xFFB8934A)],
                          ),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(
                          Icons.toll_outlined,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                      const SizedBox(width: 12),
                      const Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'MRT GOLD',
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF0F172A),
                            ),
                          ),
                          Text(
                            'Gold Finance & Vault Mobile',
                            style: TextStyle(
                              fontSize: 11,
                              color: Color(0xFF64748B),
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 22),
                  const Text(
                    'Sign in to your branch',
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Enter staff credentials and choose your active branch',
                    style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                  ),
                  const SizedBox(height: 18),
                  if (_error != null)
                    Container(
                      margin: const EdgeInsets.only(bottom: 14),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEF2F2),
                        border: Border.all(color: const Color(0xFFFECACA)),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        _error!,
                        style: const TextStyle(
                          color: Color(0xFFB91C1C),
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  TextField(
                    controller: _userCtrl,
                    textInputAction: TextInputAction.next,
                    decoration: InputDecoration(
                      labelText: 'Username',
                      hintText: 'e.g. tnagar, manager, tambaram',
                      prefixIcon: const Icon(Icons.person_outline),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _passCtrl,
                    obscureText: _obscure,
                    onSubmitted: (_) => _submit(),
                    decoration: InputDecoration(
                      labelText: 'Password',
                      prefixIcon: const Icon(Icons.lock_outline),
                      suffixIcon: IconButton(
                        icon: Icon(
                          _obscure
                              ? Icons.visibility_outlined
                              : Icons.visibility_off_outlined,
                        ),
                        onPressed: () => setState(() => _obscure = !_obscure),
                      ),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  DropdownButtonFormField<int>(
                    initialValue: _branchId,
                    decoration: InputDecoration(
                      labelText: 'Operating Branch',
                      prefixIcon: const Icon(Icons.store_outlined),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    items: _branches
                        .map(
                          (b) => DropdownMenuItem<int>(
                            value: b['id'] as int,
                            child: Text(
                              b['name'] as String,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 13),
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => setState(() => _branchId = v),
                  ),
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _loading ? null : _submit,
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFFB8934A),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 15),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: _loading
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Text(
                            'Sign In to Workspace',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 15,
                            ),
                          ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class MainShell extends StatefulWidget {
  final ApiService api;
  final Map<String, dynamic> user;
  final VoidCallback onLogout;

  const MainShell({
    super.key,
    required this.api,
    required this.user,
    required this.onLogout,
  });

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _tab = 0;
  bool _loading = true;
  Map<String, dynamic> _stats = {};
  Map<String, dynamic> _rates = {};
  List<Map<String, dynamic>> _customers = [];
  List<Map<String, dynamic>> _pledges = [];
  List<Map<String, dynamic>> _repledges = [];

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        widget.api.getStats().catchError((_) => <String, dynamic>{}),
        widget.api.getGoldRates().catchError((_) => <String, dynamic>{}),
        widget.api.getCustomers().catchError((_) => <Map<String, dynamic>>[]),
        widget.api.getPledges().catchError((_) => <Map<String, dynamic>>[]),
        widget.api.getRepledges().catchError((_) => <String, dynamic>{}),
      ]);
      if (!mounted) return;
      final repMap = results[4] as Map<String, dynamic>;
      final repList = (repMap['repledges'] as List?)
              ?.whereType<Map<String, dynamic>>()
              .toList() ??
          [];
      setState(() {
        _stats = results[0] as Map<String, dynamic>;
        _rates = results[1] as Map<String, dynamic>;
        _customers = results[2] as List<Map<String, dynamic>>;
        _pledges = results[3] as List<Map<String, dynamic>>;
        _repledges = repList;
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _formatInr(dynamic val) {
    final num n = num.tryParse(val?.toString() ?? '0') ?? 0;
    final int rounded = n.round();
    final str = rounded.abs().toString();
    if (str.length <= 3) return '${rounded < 0 ? '-' : ''}₹$str';
    final last3 = str.substring(str.length - 3);
    var rest = str.substring(0, str.length - 3);
    final parts = <String>[];
    while (rest.length > 2) {
      parts.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) parts.insert(0, rest);
    return '${rounded < 0 ? '-' : ''}₹${parts.join(',')},$last3';
  }

  @override
  Widget build(BuildContext context) {
    final branchName = widget.user['branch_name']?.toString() ?? 'Main Branch';

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'MRT GOLD',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
            Text(
              branchName,
              style: const TextStyle(
                fontSize: 11,
                color: Color(0xFF64748B),
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _loadAll,
            icon: const Icon(Icons.refresh_outlined),
            tooltip: 'Sync Data',
          ),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: CircleAvatar(
              radius: 16,
              backgroundColor: const Color(0xFFB8934A),
              child: Text(
                (widget.user['full_name']?.toString() ?? 'AD')
                    .substring(0, 2)
                    .toUpperCase(),
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ],
      ),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(color: Color(0xFFB8934A)),
            )
          : IndexedStack(
              index: _tab,
              children: [
                _DashboardTab(
                  stats: _stats,
                  rates: _rates,
                  customers: _customers,
                  pledges: _pledges,
                  formatInr: _formatInr,
                  onRefresh: _loadAll,
                  onSelectTab: (idx) => setState(() => _tab = idx),
                  onOpenPledge: _openPledgeSheet,
                  onAddCustomer: _openAddCustomerSheet,
                  onNewPledge: _openNewPledgeSheet,
                  onEditRates: _openEditRatesSheet,
                ),
                _ClientsTab(
                  customers: _customers,
                  onRefresh: _loadAll,
                  onAddCustomer: _openAddCustomerSheet,
                ),
                _PledgesTab(
                  pledges: _pledges,
                  formatInr: _formatInr,
                  onRefresh: _loadAll,
                  onOpenPledge: _openPledgeSheet,
                  onNewPledge: _openNewPledgeSheet,
                ),
                _RepledgeTab(
                  repledges: _repledges,
                  formatInr: _formatInr,
                  onRefresh: _loadAll,
                  onNewRepledge: _openNewRepledgeSheet,
                  onReleaseRepledge: (id) async {
                    await widget.api.releaseRepledge(id);
                    _loadAll();
                  },
                ),
                _MoreTab(
                  api: widget.api,
                  user: widget.user,
                  rates: _rates,
                  pledges: _pledges,
                  formatInr: _formatInr,
                  onRefresh: _loadAll,
                  onNewPledge: _openNewPledgeSheet,
                  onEditRates: _openEditRatesSheet,
                  onOpenPledge: _openPledgeSheet,
                  onLogout: widget.onLogout,
                ),
              ],
            ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (idx) => setState(() => _tab = idx),
        backgroundColor: Colors.white,
        indicatorColor: const Color(0xFFF6F2EA),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            selectedIcon: Icon(Icons.home, color: Color(0xFF9A742E)),
            label: 'Home',
          ),
          NavigationDestination(
            icon: Icon(Icons.people_outline),
            selectedIcon: Icon(Icons.people, color: Color(0xFF9A742E)),
            label: 'Clients',
          ),
          NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            selectedIcon: Icon(Icons.receipt_long, color: Color(0xFF9A742E)),
            label: 'Pledges',
          ),
          NavigationDestination(
            icon: Icon(Icons.account_balance_outlined),
            selectedIcon:
                Icon(Icons.account_balance, color: Color(0xFF9A742E)),
            label: 'Repledge',
          ),
          NavigationDestination(
            icon: Icon(Icons.grid_view_outlined),
            selectedIcon: Icon(Icons.grid_view, color: Color(0xFF9A742E)),
            label: 'More',
          ),
        ],
      ),
    );
  }

  void _openNewPledgeSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => NewPledgeSheet(
        api: widget.api,
        customers: _customers,
        rates: _rates,
        formatInr: _formatInr,
        onSaved: () {
          _loadAll();
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('New pledge created')),
            );
          }
        },
      ),
    );
  }

  void _openNewRepledgeSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => CreateRepledgeSheet(
        api: widget.api,
        pledges: _pledges,
        onSaved: _loadAll,
      ),
    );
  }

  void _openEditRatesSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => EditGoldRatesSheet(
        api: widget.api,
        rates: _rates,
        onSaved: _loadAll,
      ),
    );
  }

  void _openAddCustomerSheet() {
    final nameCtrl = TextEditingController();
    final guardianCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final aadhaarCtrl = TextEditingController();
    final addressCtrl = TextEditingController();
    String relation = 'S/O';
    bool saving = false;
    String? formError;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 20,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Register New Borrower',
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 12),
                if (formError != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      border: Border.all(color: const Color(0xFFFECACA)),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      formError!,
                      style: const TextStyle(
                        color: Color(0xFFB91C1C),
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Full Name *',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    SizedBox(
                      width: 96,
                      child: DropdownButtonFormField<String>(
                        initialValue: relation,
                        decoration: const InputDecoration(
                          labelText: 'Rel',
                          border: OutlineInputBorder(),
                        ),
                        items: const [
                          DropdownMenuItem(value: 'S/O', child: Text('S/O')),
                          DropdownMenuItem(value: 'W/O', child: Text('W/O')),
                          DropdownMenuItem(value: 'D/O', child: Text('D/O')),
                          DropdownMenuItem(value: 'C/O', child: Text('C/O')),
                        ],
                        onChanged: (v) =>
                            setModalState(() => relation = v ?? 'S/O'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: guardianCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Father / Husband Name *',
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: phoneCtrl,
                  keyboardType: TextInputType.phone,
                  maxLength: 10,
                  decoration: const InputDecoration(
                    labelText: 'Mobile Number (10 digits) *',
                    counterText: '',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: aadhaarCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 12,
                  decoration: const InputDecoration(
                    labelText: 'Aadhaar Number (12 digits) *',
                    counterText: '',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: addressCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Full Address *',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: saving
                      ? null
                      : () async {
                          final fullName = nameCtrl.text.trim();
                          final relName = guardianCtrl.text.trim();
                          final phone = phoneCtrl.text
                              .replaceAll(RegExp(r'\D'), '');
                          final aadhaar = aadhaarCtrl.text
                              .replaceAll(RegExp(r'\D'), '');
                          final address = addressCtrl.text.trim();

                          if (fullName.isEmpty ||
                              relName.isEmpty ||
                              address.isEmpty) {
                            setModalState(() => formError =
                                'Full name, guardian name, and address are required.');
                            return;
                          }
                          if (phone.length != 10) {
                            setModalState(() => formError =
                                'Mobile number must be exactly 10 digits.');
                            return;
                          }
                          if (aadhaar.length != 12) {
                            setModalState(() => formError =
                                'Aadhaar number must be exactly 12 digits.');
                            return;
                          }

                          setModalState(() {
                            saving = true;
                            formError = null;
                          });
                          try {
                            await widget.api.createCustomer({
                              'full_name': fullName,
                              'relative_relation': relation,
                              'relative_name': relName,
                              'phone': phone,
                              'aadhaar_number': aadhaar,
                              'address': address,
                            });
                            if (ctx.mounted) Navigator.pop(ctx);
                            _loadAll();
                            if (mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text('Client saved successfully'),
                                ),
                              );
                            }
                          } catch (e) {
                            setModalState(() {
                              saving = false;
                              formError =
                                  e.toString().replaceFirst('Exception: ', '');
                            });
                          }
                        },
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFFB8934A),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  child: Text(saving ? 'Saving...' : 'Save Client'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openPledgeSheet(Map<String, dynamic> pledge) {
    final amountCtrl = TextEditingController();
    String payType = 'interest_only';
    String mode = 'cash';
    bool submitting = false;
    String? payError;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final isClosed = pledge['status'] == 'closed';
          return Padding(
            padding: EdgeInsets.only(
              left: 20,
              right: 20,
              top: 20,
              bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        pledge['pledge_no']?.toString() ?? 'Pledge',
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                      Chip(
                        label: Text(
                          (pledge['status']?.toString() ?? 'active')
                              .toUpperCase(),
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Borrower: ${pledge['customer_name'] ?? 'N/A'} • ${pledge['customer_phone'] ?? ''}',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF334155),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'PRINCIPAL',
                              style: TextStyle(
                                fontSize: 10,
                                color: Color(0xFF64748B),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              _formatInr(
                                pledge['current_principal_balance'] ??
                                    pledge['loan_amount'],
                              ),
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            const Text(
                              'NET GOLD',
                              style: TextStyle(
                                fontSize: 10,
                                color: Color(0xFF64748B),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              '${pledge['total_net_weight_grams'] ?? 0}g',
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                                color: Color(0xFF9A742E),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  if (!isClosed) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Collect Payment',
                      style:
                          TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 8),
                    SegmentedButton<String>(
                      segments: const [
                        ButtonSegment(
                            value: 'interest_only', label: Text('Interest')),
                        ButtonSegment(
                            value: 'part_principal', label: Text('Part Prin')),
                        ButtonSegment(
                            value: 'full_settlement', label: Text('Close')),
                      ],
                      selected: {payType},
                      onSelectionChanged: (v) =>
                          setModalState(() => payType = v.first),
                    ),
                    if (payError != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        payError!,
                        style: const TextStyle(
                          color: Color(0xFFB91C1C),
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                    const SizedBox(height: 10),
                    TextField(
                      controller: amountCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Amount Paid (₹)',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String>(
                      initialValue: mode,
                      decoration: const InputDecoration(
                        labelText: 'Payment Mode',
                        border: OutlineInputBorder(),
                      ),
                      items: const [
                        DropdownMenuItem(value: 'cash', child: Text('CASH')),
                        DropdownMenuItem(value: 'upi', child: Text('UPI / QR')),
                        DropdownMenuItem(
                            value: 'bank', child: Text('BANK TRANSFER')),
                      ],
                      onChanged: (v) =>
                          setModalState(() => mode = v ?? 'cash'),
                    ),
                    const SizedBox(height: 14),
                    FilledButton(
                      onPressed: submitting
                          ? null
                          : () async {
                              final amt =
                                  double.tryParse(amountCtrl.text.trim()) ?? 0;
                              if (amt <= 0) {
                                setModalState(() =>
                                    payError = 'Enter a valid amount > 0');
                                return;
                              }
                              setModalState(() {
                                submitting = true;
                                payError = null;
                              });
                              try {
                                await widget.api.collectPayment({
                                  'pledge_id': pledge['id'],
                                  'payment_type': payType,
                                  'payment_mode': mode,
                                  'interest_paid':
                                      payType == 'interest_only' ? amt : 0,
                                  'principal_paid':
                                      payType == 'interest_only' ? 0 : amt,
                                  'release_packet':
                                      payType == 'full_settlement',
                                });
                                if (ctx.mounted) Navigator.pop(ctx);
                                _loadAll();
                                if (mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(
                                      content: Text('Payment recorded'),
                                    ),
                                  );
                                }
                              } catch (e) {
                                setModalState(() {
                                  submitting = false;
                                  payError = e
                                      .toString()
                                      .replaceFirst('Exception: ', '');
                                });
                              }
                            },
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFF059669),
                        padding: const EdgeInsets.symmetric(vertical: 14),
                      ),
                      child: Text(
                        submitting ? 'Processing...' : 'Confirm Payment',
                      ),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _DashboardTab extends StatelessWidget {
  final Map<String, dynamic> stats;
  final Map<String, dynamic> rates;
  final List<Map<String, dynamic>> customers;
  final List<Map<String, dynamic>> pledges;
  final String Function(dynamic) formatInr;
  final Future<void> Function() onRefresh;
  final void Function(int) onSelectTab;
  final void Function(Map<String, dynamic>) onOpenPledge;
  final VoidCallback onAddCustomer;
  final VoidCallback onNewPledge;
  final VoidCallback onEditRates;

  const _DashboardTab({
    required this.stats,
    required this.rates,
    required this.customers,
    required this.pledges,
    required this.formatInr,
    required this.onRefresh,
    required this.onSelectTab,
    required this.onOpenPledge,
    required this.onAddCustomer,
    required this.onNewPledge,
    required this.onEditRates,
  });

  @override
  Widget build(BuildContext context) {
    final activePledges = pledges
        .where((p) => p['status'] == 'active' || p['status'] == 'repledged')
        .toList();
    final totalPrincipal = activePledges.fold<double>(
      0,
      (sum, p) =>
          sum +
          (double.tryParse(
                (p['current_principal_balance'] ?? p['loan_amount'] ?? 0)
                    .toString(),
              ) ??
              0),
    );
    final totalGold = activePledges.fold<double>(
      0,
      (sum, p) =>
          sum +
          (double.tryParse((p['total_net_weight_grams'] ?? 0).toString()) ??
              0),
    );

    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Live Bullion Strip
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _RateChip(
                  label: '22K',
                  value: '${formatInr(rates['rate22k'] ?? 7200)}/g',
                ),
                const SizedBox(width: 8),
                _RateChip(
                  label: '24K',
                  value: '${formatInr(rates['rate24k'] ?? 7850)}/g',
                ),
                const SizedBox(width: 8),
                _RateChip(
                  label: '18K',
                  value: '${formatInr(rates['rate18k'] ?? 5890)}/g',
                ),
                const SizedBox(width: 8),
                _RateChip(
                  label: 'Silver',
                  value: '${formatInr(rates['silverRate10g'] ?? 960)}/10g',
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // 2x2 KPI Cards
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.45,
            children: [
              _KpiCard(
                title: 'ACTIVE PORTFOLIO',
                value: formatInr(totalPrincipal),
                sub: '${activePledges.length} active loans',
                icon: Icons.payments_outlined,
                onTap: () => onSelectTab(2),
              ),
              _KpiCard(
                title: 'TODAY COLLECTIONS',
                value: formatInr(stats['todayCollections'] ?? 0),
                sub: 'Interest & Principal',
                icon: Icons.account_balance_wallet_outlined,
                onTap: () => onSelectTab(2),
              ),
              _KpiCard(
                title: 'TOTAL CLIENTS',
                value: '${customers.length}',
                sub: 'Registered borrowers',
                icon: Icons.people_outline,
                onTap: () => onSelectTab(1),
              ),
              _KpiCard(
                title: 'GOLD STOCK',
                value: '${totalGold.toStringAsFixed(1)}g',
                sub: 'Vault + Bank custody',
                icon: Icons.scale_outlined,
                onTap: () => onSelectTab(3),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Quick Actions Row
          Row(
            children: [
              Expanded(
                child: _QuickActionBtn(
                  icon: Icons.add_circle_outline,
                  label: 'New Pledge',
                  onTap: onNewPledge,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _QuickActionBtn(
                  icon: Icons.person_add_outlined,
                  label: 'New Client',
                  onTap: onAddCustomer,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _QuickActionBtn(
                  icon: Icons.currency_rupee_outlined,
                  label: 'Sync Rates',
                  onTap: onEditRates,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _QuickActionBtn(
                  icon: Icons.grid_view_outlined,
                  label: 'All Modules',
                  onTap: () => onSelectTab(4),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),

          const Text(
            'Recent Pawn Packets',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: Color(0xFF0F172A),
            ),
          ),
          const SizedBox(height: 8),
          if (pledges.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: Text('No pawn packets found.')),
              ),
            )
          else
            ...pledges.take(6).map(
                  (p) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      onTap: () => onOpenPledge(p),
                      title: Text(
                        '${p['pledge_no'] ?? ''} • ${p['customer_name'] ?? ''}',
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 13.5,
                        ),
                      ),
                      subtitle: Text(
                        '${p['total_net_weight_grams'] ?? 0}g Net • ${(p['status'] ?? 'active').toString().toUpperCase()}',
                        style: const TextStyle(fontSize: 12),
                      ),
                      trailing: Text(
                        formatInr(
                          p['current_principal_balance'] ?? p['loan_amount'],
                        ),
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 14,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                    ),
                  ),
                ),
        ],
      ),
    );
  }
}

class _RateChip extends StatelessWidget {
  final String label;
  final String value;

  const _RateChip({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Row(
        children: [
          Text(
            '$label: ',
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: Color(0xFF9A742E),
            ),
          ),
          Text(
            value,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              color: Color(0xFF0F172A),
            ),
          ),
        ],
      ),
    );
  }
}

class _KpiCard extends StatelessWidget {
  final String title;
  final String value;
  final String sub;
  final IconData icon;
  final VoidCallback onTap;

  const _KpiCard({
    required this.title,
    required this.value,
    required this.sub,
    required this.icon,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF64748B),
                      ),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  Icon(icon, size: 18, color: const Color(0xFF0F172A)),
                ],
              ),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.w800,
                  color: Color(0xFF0F172A),
                ),
              ),
              Text(
                sub,
                style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)),
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _QuickActionBtn extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _QuickActionBtn({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
          child: Column(
            children: [
              Icon(icon, size: 20, color: const Color(0xFF0F172A)),
              const SizedBox(height: 4),
              Text(
                label,
                style:
                    const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ClientsTab extends StatefulWidget {
  final List<Map<String, dynamic>> customers;
  final Future<void> Function() onRefresh;
  final VoidCallback onAddCustomer;

  const _ClientsTab({
    required this.customers,
    required this.onRefresh,
    required this.onAddCustomer,
  });

  @override
  State<_ClientsTab> createState() => _ClientsTabState();
}

class _ClientsTabState extends State<_ClientsTab> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final filtered = widget.customers.where((c) {
      if (_query.trim().isEmpty) return true;
      final q = _query.trim().toLowerCase();
      return (c['full_name']?.toString().toLowerCase().contains(q) ?? false) ||
          (c['customer_code']?.toString().toLowerCase().contains(q) ?? false) ||
          (c['phone']?.toString().toLowerCase().contains(q) ?? false);
    }).toList();

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  onChanged: (v) => setState(() => _query = v),
                  decoration: InputDecoration(
                    hintText: 'Search client name, ID, phone...',
                    prefixIcon: const Icon(Icons.search),
                    filled: true,
                    fillColor: Colors.white,
                    contentPadding: const EdgeInsets.symmetric(vertical: 0),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton.icon(
                onPressed: widget.onAddCustomer,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFFB8934A),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                ),
                icon: const Icon(Icons.add, size: 18),
                label: const Text('Add'),
              ),
            ],
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: widget.onRefresh,
            child: ListView.builder(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              itemCount: filtered.length,
              itemBuilder: (ctx, idx) {
                final c = filtered[idx];
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: const Color(0xFFF6F2EA),
                      child: Text(
                        (c['full_name']?.toString() ?? 'C')
                            .substring(0, 1)
                            .toUpperCase(),
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF9A742E),
                        ),
                      ),
                    ),
                    title: Text(
                      c['full_name']?.toString() ?? '',
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 14,
                      ),
                    ),
                    subtitle: Text(
                      '${c['customer_code'] ?? ''} • ${c['phone'] ?? ''}',
                      style: const TextStyle(fontSize: 12),
                    ),
                    trailing: Chip(
                      label: Text(
                        c['kyc_status'] == 'verified' ? 'Verified' : 'Pending',
                        style: const TextStyle(fontSize: 10),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _PledgesTab extends StatefulWidget {
  final List<Map<String, dynamic>> pledges;
  final String Function(dynamic) formatInr;
  final Future<void> Function() onRefresh;
  final void Function(Map<String, dynamic>) onOpenPledge;
  final VoidCallback onNewPledge;

  const _PledgesTab({
    required this.pledges,
    required this.formatInr,
    required this.onRefresh,
    required this.onOpenPledge,
    required this.onNewPledge,
  });

  @override
  State<_PledgesTab> createState() => _PledgesTabState();
}

class _PledgesTabState extends State<_PledgesTab> {
  String _status = 'all';
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final filtered = widget.pledges.where((p) {
      if (_status != 'all' && p['status'] != _status) return false;
      if (_query.trim().isNotEmpty) {
        final q = _query.trim().toLowerCase();
        return (p['pledge_no']?.toString().toLowerCase().contains(q) ??
                false) ||
            (p['customer_name']?.toString().toLowerCase().contains(q) ?? false);
      }
      return true;
    }).toList();

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  onChanged: (v) => setState(() => _query = v),
                  decoration: InputDecoration(
                    hintText: 'Search PKT no or borrower...',
                    prefixIcon: const Icon(Icons.search),
                    filled: true,
                    fillColor: Colors.white,
                    contentPadding: const EdgeInsets.symmetric(vertical: 0),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton.icon(
                onPressed: widget.onNewPledge,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFFB8934A),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                ),
                icon: const Icon(Icons.add, size: 18),
                label: const Text('New'),
              ),
            ],
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          child: Row(
            children: ['all', 'active', 'repledged', 'closed'].map((st) {
              final selected = _status == st;
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(st.toUpperCase()),
                  selected: selected,
                  onSelected: (_) => setState(() => _status = st),
                ),
              );
            }).toList(),
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: widget.onRefresh,
            child: ListView.builder(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              itemCount: filtered.length,
              itemBuilder: (ctx, idx) {
                final p = filtered[idx];
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    onTap: () => widget.onOpenPledge(p),
                    title: Text(
                      '${p['pledge_no'] ?? ''} — ${p['customer_name'] ?? ''}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13.5,
                      ),
                    ),
                    subtitle: Text(
                      '${p['total_net_weight_grams'] ?? 0}g • Due: ${p['due_date'] ?? 'N/A'}',
                      style: const TextStyle(fontSize: 12),
                    ),
                    trailing: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          widget.formatInr(
                            p['current_principal_balance'] ?? p['loan_amount'],
                          ),
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        Text(
                          (p['status'] ?? 'active').toString().toUpperCase(),
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF9A742E),
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _RepledgeTab extends StatelessWidget {
  final List<Map<String, dynamic>> repledges;
  final String Function(dynamic) formatInr;
  final Future<void> Function() onRefresh;
  final VoidCallback onNewRepledge;
  final Future<void> Function(dynamic id) onReleaseRepledge;

  const _RepledgeTab({
    required this.repledges,
    required this.formatInr,
    required this.onRefresh,
    required this.onNewRepledge,
    required this.onReleaseRepledge,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: FloatingActionButton.extended(
        onPressed: onNewRepledge,
        backgroundColor: const Color(0xFF1D4ED8),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add),
        label: const Text('Repledge'),
      ),
      body: RefreshIndicator(
        onRefresh: onRefresh,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 88),
          children: [
            if (repledges.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Center(child: Text('No bank repledges recorded.')),
                ),
              )
            else
              ...repledges.map(
                (r) => Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  child: ListTile(
                    onTap: r['status'] == 'released'
                        ? null
                        : () {
                            showModalBottomSheet(
                              context: context,
                              backgroundColor: Colors.white,
                              builder: (ctx) => Padding(
                                padding: const EdgeInsets.all(20),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  crossAxisAlignment: CrossAxisAlignment.stretch,
                                  children: [
                                    Text('${r['repledge_no']} • ${r['bank_name']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                                    const SizedBox(height: 6),
                                    Text('Packet: ${r['pledge_no']} (${r['customer_name']})'),
                                    const SizedBox(height: 16),
                                    FilledButton.icon(
                                      onPressed: () async {
                                        Navigator.pop(ctx);
                                        await onReleaseRepledge(r['id']);
                                      },
                                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFF059669)),
                                      icon: const Icon(Icons.check_circle_outline),
                                      label: const Text('Release Jewels to Shop Vault'),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                    title: Text(
                      '${r['repledge_no'] ?? ''} • ${r['bank_name'] ?? ''}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13.5,
                      ),
                    ),
                    subtitle: Text(
                      'Packet: ${r['pledge_no'] ?? ''} (${r['customer_name'] ?? ''}) • ${r['gold_weight_grams'] ?? 0}g',
                      style: const TextStyle(fontSize: 12),
                    ),
                    trailing: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          formatInr(
                            r['current_bank_loan_balance'] ??
                                r['bank_loan_amount'],
                          ),
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        Text(
                          (r['status'] ?? 'active').toString().toUpperCase(),
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF1D4ED8),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _MoreTab extends StatefulWidget {
  final ApiService api;
  final Map<String, dynamic> user;
  final Map<String, dynamic> rates;
  final List<Map<String, dynamic>> pledges;
  final String Function(dynamic) formatInr;
  final Future<void> Function() onRefresh;
  final VoidCallback onNewPledge;
  final VoidCallback onEditRates;
  final void Function(Map<String, dynamic>) onOpenPledge;
  final VoidCallback onLogout;

  const _MoreTab({
    required this.api,
    required this.user,
    required this.rates,
    required this.pledges,
    required this.formatInr,
    required this.onRefresh,
    required this.onNewPledge,
    required this.onEditRates,
    required this.onOpenPledge,
    required this.onLogout,
  });

  @override
  State<_MoreTab> createState() => _MoreTabState();
}

class _MoreTabState extends State<_MoreTab> {
  final _weightCtrl = TextEditingController(text: '10');
  String _purity = '22K';
  double _ltv = 75;

  @override
  void dispose() {
    _weightCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final weight = double.tryParse(_weightCtrl.text.trim()) ?? 0;
    final ratePerG = _purity == '24K'
        ? (num.tryParse((widget.rates['rate24k'] ?? 7850).toString()) ?? 7850)
        : _purity == '18K'
            ? (num.tryParse((widget.rates['rate18k'] ?? 5890).toString()) ??
                5890)
            : (num.tryParse((widget.rates['rate22k'] ?? 7200).toString()) ??
                7200);
    final marketVal = weight * ratePerG;
    final eligibleLoan = marketVal * (_ltv / 100);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor: const Color(0xFF0F172A),
              child: Text(
                (widget.user['full_name']?.toString() ?? 'AD')
                    .substring(0, 2)
                    .toUpperCase(),
                style: const TextStyle(color: Colors.white, fontSize: 12),
              ),
            ),
            title: Text(
              widget.user['full_name']?.toString() ?? 'Staff',
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            subtitle: Text(
              '${widget.user['role'] ?? ''} • ${widget.user['branch_name'] ?? ''}',
              style: const TextStyle(fontSize: 12),
            ),
          ),
        ),
        const SizedBox(height: 14),
        const Text(
          'CRM Modules',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: Color(0xFF0F172A)),
        ),
        const SizedBox(height: 8),
        GridView.count(
          crossAxisCount: 3,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          childAspectRatio: 1.15,
          children: [
            _QuickActionBtn(
              icon: Icons.add_circle_outline,
              label: 'New Pledge',
              onTap: widget.onNewPledge,
            ),
            _QuickActionBtn(
              icon: Icons.receipt_outlined,
              label: 'Billing View',
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => BillingRegisterScreen(api: widget.api, formatInr: widget.formatInr),
                ),
              ),
            ),
            _QuickActionBtn(
              icon: Icons.menu_book_outlined,
              label: 'Accounts',
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => AccountsDayBookScreen(api: widget.api, formatInr: widget.formatInr),
                ),
              ),
            ),
            _QuickActionBtn(
              icon: Icons.notifications_active_outlined,
              label: 'Action/Due',
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => ActionPendingScreen(
                    pledges: widget.pledges,
                    formatInr: widget.formatInr,
                    onOpenPledge: widget.onOpenPledge,
                  ),
                ),
              ),
            ),
            _QuickActionBtn(
              icon: Icons.storage_outlined,
              label: 'Masters',
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => MastersScreen(api: widget.api)),
              ),
            ),
            _QuickActionBtn(
              icon: Icons.badge_outlined,
              label: 'Staff',
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => StaffDirectoryScreen(api: widget.api)),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: widget.onEditRates,
          icon: const Icon(Icons.currency_rupee_outlined),
          label: const Text('Update Live Gold Rates'),
        ),
        const SizedBox(height: 14),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Quick Gold Loan LTV Calculator',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _weightCtrl,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (_) => setState(() {}),
                  decoration: const InputDecoration(
                    labelText: 'Net Gold Weight (grams)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: '22K', label: Text('22K')),
                    ButtonSegment(value: '24K', label: Text('24K')),
                    ButtonSegment(value: '18K', label: Text('18K')),
                  ],
                  selected: {_purity},
                  onSelectionChanged: (v) =>
                      setState(() => _purity = v.first),
                ),
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('LTV Margin: ${_ltv.round()}%'),
                    Text(
                      'Rate: ${widget.formatInr(ratePerG)}/g',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
                Slider(
                  value: _ltv,
                  min: 50,
                  max: 85,
                  divisions: 7,
                  activeColor: const Color(0xFFB8934A),
                  onChanged: (v) => setState(() => _ltv = v),
                ),
                const Divider(),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Market Value'),
                    Text(
                      widget.formatInr(marketVal),
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Eligible Loan',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                    Text(
                      widget.formatInr(eligibleLoan),
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        color: Color(0xFF9A742E),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: widget.onRefresh,
          icon: const Icon(Icons.sync),
          label: const Text('Sync Live Data'),
        ),
        const SizedBox(height: 10),
        FilledButton.icon(
          onPressed: widget.onLogout,
          style: FilledButton.styleFrom(
            backgroundColor: const Color(0xFFDC2626),
            padding: const EdgeInsets.symmetric(vertical: 14),
          ),
          icon: const Icon(Icons.logout),
          label: const Text('Sign Out'),
        ),
      ],
    );
  }
}
