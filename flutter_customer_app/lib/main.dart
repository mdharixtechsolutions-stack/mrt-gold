import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'services/customer_api.dart';
import 'services/pdf_service.dart';

void main() {
  runApp(const MRT GoldCustomerApp());
}

class MRT GoldCustomerApp extends StatelessWidget {
  const MRT GoldCustomerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'MRT Gold Customer',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0B1E40),
          primary: const Color(0xFF0B1E40),
          secondary: const Color(0xFFD97706),
          surface: const Color(0xFFF4F7FB),
        ),
        scaffoldBackgroundColor: const Color(0xFFF4F7FB),
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFF0B1E40),
          foregroundColor: Colors.white,
          elevation: 0,
        ),
      ),
      home: const CustomerRootPage(),
    );
  }
}

String formatInr(num? value) {
  final n = (value ?? 0).round();
  final s = n.abs().toString();
  if (s.length <= 3) return '${n < 0 ? '-' : ''}₹$s';
  final last3 = s.substring(s.length - 3);
  var rest = s.substring(0, s.length - 3);
  final parts = <String>[];
  while (rest.length > 2) {
    parts.insert(0, rest.substring(rest.length - 2));
    rest = rest.substring(0, rest.length - 2);
  }
  if (rest.isNotEmpty) parts.insert(0, rest);
  return '${n < 0 ? '-' : ''}₹${parts.join(',')},$last3';
}

double asDouble(dynamic v, [double fallback = 0]) {
  if (v == null) return fallback;
  if (v is num) return v.toDouble();
  return double.tryParse(v.toString()) ?? fallback;
}

int asInt(dynamic v, [int fallback = 0]) {
  if (v == null) return fallback;
  if (v is num) return v.toInt();
  return int.tryParse(v.toString()) ?? fallback;
}

String formatDmy(dynamic iso) {
  final raw = (iso ?? '').toString().split('T').first.trim();
  if (raw.isEmpty) return '-';
  final parts = raw.split('-');
  if (parts.length == 3 && parts[0].length == 4) {
    return '${parts[2]}/${parts[1]}/${parts[0]}';
  }
  return raw;
}

Widget buildSmartImage(String url, {double width = 56, double height = 56, IconData fallbackIcon = Icons.image_outlined}) {
  if (url.isEmpty) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: const Color(0xFFF1F5F9),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: const Color(0xFFCBD5E1)),
      ),
      alignment: Alignment.center,
      child: Icon(fallbackIcon, size: width * 0.45, color: Colors.black38),
    );
  }
  if (url.startsWith('data:image')) {
    final comma = url.indexOf(',');
    if (comma != -1) {
      try {
        final bytes = base64Decode(url.substring(comma + 1));
        return ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: Image.memory(bytes, width: width, height: height, fit: BoxFit.contain),
        );
      } catch (_) {}
    }
  }
  return ClipRRect(
    borderRadius: BorderRadius.circular(8),
    child: Image.network(
      url,
      width: width,
      height: height,
      fit: BoxFit.contain,
      errorBuilder: (_, _, _) => Container(
        width: width,
        height: height,
        decoration: BoxDecoration(
          color: const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(8),
        ),
        alignment: Alignment.center,
        child: Icon(fallbackIcon, size: width * 0.45, color: Colors.black38),
      ),
    ),
  );
}

class CustomerRootPage extends StatefulWidget {
  const CustomerRootPage({super.key});

  @override
  State<CustomerRootPage> createState() => _CustomerRootPageState();
}

class _CustomerRootPageState extends State<CustomerRootPage> {
  final CustomerApi _api = CustomerApi();
  bool _checkingAuth = true;
  bool _isLoggedIn = false;
  bool _isOfflineCached = false;
  Map<String, dynamic>? _dashboard;
  Map<String, dynamic>? _publicConfig;
  String? _startupError;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    setState(() {
      _checkingAuth = true;
      _startupError = null;
      _isOfflineCached = false;
    });
    try {
      final token = await _api.getToken();
      try {
        final cfg = await _api.getConfig();
        _publicConfig = cfg;
      } catch (_) {
        // Ignore config fetch failure if offline and cached dashboard exists
      }

      if (token != null && token.isNotEmpty) {
        try {
          final dash = await _api.getDashboard();
          if (mounted) {
            setState(() {
              _dashboard = dash;
              _isLoggedIn = true;
              _isOfflineCached = false;
              _checkingAuth = false;
            });
          }
          return;
        } on CustomerApiException catch (e) {
          if (e.statusCode != 401 && e.statusCode != 403) {
            _startupError = e.message;
          }
        } catch (e) {
          final cached = await _api.getCachedDashboard();
          if (cached != null) {
            final cfg = (cached['config'] as Map?)?.cast<String, dynamic>();
            if (cfg == null || cfg['offline_cache'] != false) {
              if (mounted) {
                setState(() {
                  _dashboard = cached;
                  _isLoggedIn = true;
                  _isOfflineCached = true;
                  _checkingAuth = false;
                });
              }
              return;
            }
          }
          _startupError = e.toString();
        }
      }
    } catch (e) {
      _startupError = e.toString();
    }
    if (mounted) {
      setState(() {
        _isLoggedIn = false;
        _checkingAuth = false;
      });
    }
  }

  Future<void> _refreshDashboard({bool silent = false}) async {
    try {
      final dash = await _api.getDashboard();
      if (mounted) {
        setState(() {
          _dashboard = dash;
          _isLoggedIn = true;
          _isOfflineCached = false;
        });
      }
    } catch (e) {
      if (!silent) {
        final cached = await _api.getCachedDashboard();
        if (cached != null && mounted) {
          setState(() {
            _dashboard = cached;
            _isOfflineCached = true;
          });
        }
        rethrow;
      }
    }
  }

  Future<void> _logout() async {
    await _api.clearSession();
    if (mounted) {
      setState(() {
        _isLoggedIn = false;
        _dashboard = null;
        _isOfflineCached = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_checkingAuth) {
      return const Scaffold(
        backgroundColor: Color(0xFF0B1E40),
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CircularProgressIndicator(color: Color(0xFFF59E0B)),
              SizedBox(height: 16),
              Text(
                'MRT Gold Customer',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      );
    }

    final cfgMap = (_publicConfig?['config'] as Map?)?.cast<String, dynamic>();
    if (cfgMap != null && cfgMap['enabled'] == false) {
      return Scaffold(
        backgroundColor: const Color(0xFF0B1E40),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Card(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.lock_outline, size: 48, color: Color(0xFFD97706)),
                    const SizedBox(height: 12),
                    const Text(
                      'Customer App Disabled',
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'The Customer Portal is currently disabled by the branch administrator.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.black54),
                    ),
                    const SizedBox(height: 16),
                    ElevatedButton.icon(
                      onPressed: _bootstrap,
                      icon: const Icon(Icons.refresh),
                      label: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }

    if (!_isLoggedIn || _dashboard == null) {
      return CustomerLoginPage(
        api: _api,
        publicConfig: _publicConfig,
        initialError: _startupError,
        onAuthenticated: () => _refreshDashboard(silent: false),
      );
    }

    return CustomerHomePage(
      api: _api,
      dashboard: _dashboard!,
      isOfflineCached: _isOfflineCached,
      onRefresh: _refreshDashboard,
      onLogout: _logout,
    );
  }
}

class CustomerLoginPage extends StatefulWidget {
  final CustomerApi api;
  final Map<String, dynamic>? publicConfig;
  final String? initialError;
  final Future<void> Function() onAuthenticated;

  const CustomerLoginPage({
    super.key,
    required this.api,
    required this.publicConfig,
    required this.onAuthenticated,
    this.initialError,
  });

  @override
  State<CustomerLoginPage> createState() => _CustomerLoginPageState();
}

class _CustomerLoginPageState extends State<CustomerLoginPage> {
  final _phoneCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _confirmPassCtrl = TextEditingController();
  bool _isSetupMode = false;
  bool _obscure = true;
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _error = widget.initialError;
    _loadSavedPhone();
  }

  Future<void> _loadSavedPhone() async {
    final saved = await widget.api.getSavedPhone();
    if (saved != null && saved.isNotEmpty && mounted) {
      _phoneCtrl.text = saved;
    }
  }

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _passCtrl.dispose();
    _confirmPassCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final phone = _phoneCtrl.text.trim();
    final pass = _passCtrl.text;
    if (phone.length < 10) {
      setState(() => _error = 'Enter your registered 10-digit mobile number.');
      return;
    }
    if (pass.length < 4) {
      setState(() => _error = 'Password must be at least 4 characters.');
      return;
    }
    if (_isSetupMode && pass != _confirmPassCtrl.text) {
      setState(() => _error = 'Passwords do not match.');
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_isSetupMode) {
        await widget.api.setupPassword(phone: phone, password: pass);
      } else {
        await widget.api.login(phone: phone, password: pass);
      }
      await widget.onAuthenticated();
    } on CustomerApiException catch (e) {
      if (mounted) {
        setState(() {
          if (e.needsPasswordSetup) {
            _isSetupMode = true;
          }
          _error = e.message;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _error = 'Connection error: $e');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final compName =
        widget.publicConfig?['companyProfile']?['company_name']?.toString() ??
            'MRT Gold Gold Finance';
    final rates = (widget.publicConfig?['goldRates'] as Map?)?.cast<String, dynamic>();
    final showRates = widget.publicConfig?['config']?['live_gold_rate'] != false;

    return Scaffold(
      backgroundColor: const Color(0xFF0B1E40),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF59E0B).withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: const Color(0xFFF59E0B), width: 1.5),
                        ),
                        child: const Icon(Icons.diamond_outlined,
                            color: Color(0xFFF59E0B), size: 32),
                      ),
                      const SizedBox(width: 12),
                      Flexible(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              compName,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 19,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const Text(
                              'Customer Gold Loan Portal',
                              style: TextStyle(color: Colors.white70, fontSize: 12),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  if (showRates && rates != null) ...[
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                        color: const Color(0xFF132B54),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: Colors.white12),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceAround,
                        children: [
                          _RatePill(label: '24K/g', value: formatInr(asDouble(rates['rate24k']))),
                          _RatePill(label: '22K/g', value: formatInr(asDouble(rates['rate22k']))),
                          _RatePill(label: '18K/g', value: formatInr(asDouble(rates['rate18k']))),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 20),
                  Card(
                    elevation: 6,
                    color: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
                    child: Padding(
                      padding: const EdgeInsets.all(22),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: _ModeTab(
                                  label: 'Sign In',
                                  active: !_isSetupMode,
                                  onTap: () => setState(() {
                                    _isSetupMode = false;
                                    _error = null;
                                  }),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: _ModeTab(
                                  label: 'Set Password',
                                  active: _isSetupMode,
                                  onTap: () => setState(() {
                                    _isSetupMode = true;
                                    _error = null;
                                  }),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 18),
                          Text(
                            _isSetupMode
                                ? 'Create Customer Password'
                                : 'Customer Mobile Login',
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF0B1E40),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            _isSetupMode
                                ? 'Enter your registered mobile number to set your password and link your Customer ID.'
                                : 'Sign in with your registered mobile number to view loans, notices & receipts.',
                            style: const TextStyle(fontSize: 12.5, color: Colors.black54),
                          ),
                          const SizedBox(height: 16),
                          if (_error != null) ...[
                            Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: const Color(0xFFFEF2F2),
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(color: const Color(0xFFFCA5A5)),
                              ),
                              child: Text(
                                _error!,
                                style: const TextStyle(
                                    color: Color(0xFFB91C1C), fontSize: 12.5),
                              ),
                            ),
                            const SizedBox(height: 12),
                          ],
                          TextField(
                            controller: _phoneCtrl,
                            keyboardType: TextInputType.phone,
                            decoration: InputDecoration(
                              labelText: 'Registered Mobile Number',
                              prefixIcon: const Icon(Icons.phone_android),
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            controller: _passCtrl,
                            obscureText: _obscure,
                            decoration: InputDecoration(
                              labelText: _isSetupMode ? 'New Password (min 4 chars)' : 'Password',
                              prefixIcon: const Icon(Icons.lock_outline),
                              suffixIcon: IconButton(
                                icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
                                onPressed: () => setState(() => _obscure = !_obscure),
                              ),
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                          if (_isSetupMode) ...[
                            const SizedBox(height: 12),
                            TextField(
                              controller: _confirmPassCtrl,
                              obscureText: _obscure,
                              decoration: InputDecoration(
                                labelText: 'Confirm Password',
                                prefixIcon: const Icon(Icons.verified_user_outlined),
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                            ),
                          ],
                          const SizedBox(height: 18),
                          SizedBox(
                            height: 48,
                            child: ElevatedButton(
                              onPressed: _loading ? null : _submit,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: const Color(0xFF0B1E40),
                                foregroundColor: Colors.white,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              child: _loading
                                  ? const SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                          strokeWidth: 2, color: Colors.white),
                                    )
                                  : Text(
                                      _isSetupMode ? 'Set Password & Sign In' : 'Sign In',
                                      style: const TextStyle(
                                          fontSize: 15, fontWeight: FontWeight.w700),
                                    ),
                            ),
                          ),
                        ],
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

class _RatePill extends StatelessWidget {
  final String label;
  final String value;
  const _RatePill({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(label, style: const TextStyle(color: Colors.white60, fontSize: 11)),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(
            color: Color(0xFFFBBF24),
            fontWeight: FontWeight.w800,
            fontSize: 13.5,
          ),
        ),
      ],
    );
  }
}

class _ModeTab extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;
  const _ModeTab({required this.label, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: active ? const Color(0xFF0B1E40) : const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(10),
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          style: TextStyle(
            color: active ? Colors.white : const Color(0xFF334155),
            fontWeight: FontWeight.w700,
            fontSize: 13,
          ),
        ),
      ),
    );
  }
}

class CustomerHomePage extends StatefulWidget {
  final CustomerApi api;
  final Map<String, dynamic> dashboard;
  final bool isOfflineCached;
  final Future<void> Function({bool silent}) onRefresh;
  final Future<void> Function() onLogout;

  const CustomerHomePage({
    super.key,
    required this.api,
    required this.dashboard,
    required this.isOfflineCached,
    required this.onRefresh,
    required this.onLogout,
  });

  @override
  State<CustomerHomePage> createState() => _CustomerHomePageState();
}

class _CustomerHomePageState extends State<CustomerHomePage> {
  int _tabIndex = 0;
  Timer? _liveSyncTimer;

  @override
  void initState() {
    super.initState();
    // Auto-sync every 15 seconds so Admin-created bills & updates appear live
    _liveSyncTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      widget.onRefresh(silent: true);
    });
  }

  @override
  void dispose() {
    _liveSyncTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final config =
        (widget.dashboard['config'] as Map?)?.cast<String, dynamic>() ?? {};
    final customer =
        (widget.dashboard['customer'] as Map?)?.cast<String, dynamic>() ?? {};
    final company =
        (widget.dashboard['companyProfile'] as Map?)?.cast<String, dynamic>() ?? {};
    final rates =
        (widget.dashboard['goldRates'] as Map?)?.cast<String, dynamic>() ?? {};
    final summary =
        (widget.dashboard['summary'] as Map?)?.cast<String, dynamic>() ?? {};
    final loans = (widget.dashboard['loans'] as List?) ?? [];
    final requests = (widget.dashboard['loan_requests'] as List?) ?? [];
    final schemes = (widget.dashboard['schemes'] as List?) ?? [];

    final showGoldRates = config['live_gold_rate'] != false;
    final showLoanRequest = config['loan_request'] != false;
    final showPartRelease = config['part_jewel_release'] != false;
    final showUpiPayment = config['upi_payment'] != false;
    final showPledgePrint = config['pledge_print'] != false;
    final showNotices = config['notices'] != false;
    final showCalculator = config['gold_calculator'] != false;
    final showDueReminders = config['due_reminders'] != false;
    final showBranchContact = config['branch_contact'] != false;
    final showPdfShare = config['pdf_share'] != false;

    final tabs = <String>['loans'];
    if (showLoanRequest) tabs.add('request');
    if (showCalculator) tabs.add('calculator');

    final safeIndex = _tabIndex.clamp(0, tabs.length - 1);
    final currentTabKey = tabs[safeIndex];

    final dueSoonLoans = loans.where((raw) {
      final l = (raw as Map).cast<String, dynamic>();
      final st = (l['status'] ?? '').toString().toLowerCase();
      if (st == 'closed' || st == 'released') return false;
      return l['is_due_soon'] == true || l['has_unpaid_overdue'] == true;
    }).toList();

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              company['company_name']?.toString() ?? 'MRT Gold Customer',
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
            Text(
              '${customer['full_name'] ?? 'Customer'} • ${customer['customer_code'] ?? ''}',
              style: const TextStyle(fontSize: 11.5, color: Colors.white70),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: () async {
              try {
                await widget.onRefresh(silent: false);
              } catch (e) {
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('Offline or sync failed: $e')),
                  );
                }
              }
            },
          ),
          IconButton(
            tooltip: 'Sign Out',
            icon: const Icon(Icons.logout),
            onPressed: widget.onLogout,
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => widget.onRefresh(silent: false),
        child: ListView(
          padding: const EdgeInsets.all(14),
          children: [
            if (widget.isOfflineCached) ...[
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFFFBBF24)),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.cloud_off, size: 16, color: Color(0xFFB45309)),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Showing offline cached data. Pull down to sync when online.',
                        style: TextStyle(fontSize: 11.5, color: Color(0xFF92400E)),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            if (showGoldRates) _buildLiveGoldStrip(rates),
            const SizedBox(height: 12),
            _buildCustomerSummaryCards(customer, summary),
            if (showDueReminders && dueSoonLoans.isNotEmpty) ...[
              const SizedBox(height: 12),
              _buildDueReminderCard(dueSoonLoans),
            ],
            const SizedBox(height: 14),
            if (currentTabKey == 'loans') ...[
              _buildSectionHeader('Your Gold Loans (${loans.length})'),
              const SizedBox(height: 8),
              if (loans.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(20),
                    child: Text(
                      'No gold loans linked to your Customer ID yet.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.black54),
                    ),
                  ),
                )
              else
                ...loans.map((raw) {
                  final loan = (raw as Map).cast<String, dynamic>();
                  return _LoanCard(
                    loan: loan,
                    customer: customer,
                    company: company,
                    showNotices: showNotices,
                    showPledgePrint: showPledgePrint,
                    showUpiPayment: showUpiPayment,
                    showPdfShare: showPdfShare,
                    onOpenPledgePrint: () =>
                        _openPledgePrint(loan, customer, company, showPdfShare),
                    onOpenPayment: () =>
                        _openPaymentSheet(loan, company, showPdfShare),
                  );
                }),
              if (showBranchContact) ...[
                const SizedBox(height: 8),
                _BranchContactCard(company: company),
              ],
            ] else if (currentTabKey == 'request') ...[
              _RequestLoanSection(
                api: widget.api,
                loans: loans,
                requests: requests,
                allowPartRelease: showPartRelease,
                onSubmitted: () => widget.onRefresh(silent: false),
              ),
            ] else if (currentTabKey == 'calculator') ...[
              _GoldLoanCalculatorSection(
                rates: rates,
                schemes: schemes,
              ),
            ],
            const SizedBox(height: 24),
          ],
        ),
      ),
      bottomNavigationBar: tabs.length > 1
          ? NavigationBar(
              selectedIndex: safeIndex,
              onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
              destinations: [
                const NavigationDestination(
                  icon: Icon(Icons.account_balance_wallet_outlined),
                  selectedIcon: Icon(Icons.account_balance_wallet),
                  label: 'My Loans',
                ),
                if (showLoanRequest)
                  const NavigationDestination(
                    icon: Icon(Icons.add_circle_outline),
                    selectedIcon: Icon(Icons.add_circle),
                    label: 'Request Loan',
                  ),
                if (showCalculator)
                  const NavigationDestination(
                    icon: Icon(Icons.calculate_outlined),
                    selectedIcon: Icon(Icons.calculate),
                    label: 'Calculator',
                  ),
              ],
            )
          : null,
    );
  }

  Widget _buildDueReminderCard(List<dynamic> dueSoonLoans) {
    final first = (dueSoonLoans.first as Map).cast<String, dynamic>();
    final overdue = first['has_unpaid_overdue'] == true;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: overdue ? const Color(0xFFFEF2F2) : const Color(0xFFEFF6FF),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: overdue ? const Color(0xFFFCA5A5) : const Color(0xFF93C5FD),
        ),
      ),
      child: Row(
        children: [
          Icon(
            overdue ? Icons.warning_amber_rounded : Icons.event_available,
            color: overdue ? const Color(0xFFB91C1C) : const Color(0xFF1D4ED8),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  overdue ? 'Payment Reminder (${dueSoonLoans.length})' : 'Upcoming Due / Maturity',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 12.5,
                    color: overdue ? const Color(0xFFB91C1C) : const Color(0xFF1E3A8A),
                  ),
                ),
                Text(
                  overdue
                      ? '${first['pledge_no']} has unpaid interest of ${formatInr(asDouble(first['interest_due']))}.'
                      : '${first['pledge_no']} matures on ${first['due_date']} (${first['due_days_remaining']} days left).',
                  style: const TextStyle(fontSize: 11.5, color: Colors.black87),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLiveGoldStrip(Map<String, dynamic> rates) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF0B1E40), Color(0xFF17366D)],
        ),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(Icons.trending_up, color: Color(0xFFFBBF24), size: 16),
              SizedBox(width: 6),
              Text(
                'LIVE BULLION RATES',
                style: TextStyle(
                  color: Color(0xFFFBBF24),
                  fontWeight: FontWeight.w800,
                  fontSize: 11,
                  letterSpacing: 0.7,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _RatePill(label: '24K Gold / g', value: formatInr(asDouble(rates['rate24k']))),
              _RatePill(label: '22K Gold / g', value: formatInr(asDouble(rates['rate22k']))),
              _RatePill(label: '18K Gold / g', value: formatInr(asDouble(rates['rate18k']))),
              _RatePill(
                label: 'Silver / 10g',
                value: formatInr(asDouble(rates['silverRate10g'])),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildCustomerSummaryCards(
    Map<String, dynamic> customer,
    Map<String, dynamic> summary,
  ) {
    return Column(
      children: [
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: const Color(0xFFE2E8F0)),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 22,
                backgroundColor: const Color(0xFF0B1E40),
                child: Text(
                  (customer['full_name']?.toString() ?? 'C').substring(0, 1).toUpperCase(),
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFEF3C7),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            customer['customer_code']?.toString() ?? 'CUST',
                            style: const TextStyle(
                              color: Color(0xFF92400E),
                              fontWeight: FontWeight.w800,
                              fontSize: 11,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          '${summary['activeCount'] ?? 0} Active • ${summary['closedCount'] ?? 0} Closed',
                          style: const TextStyle(fontSize: 11.5, color: Colors.black54),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      customer['full_name']?.toString() ?? '',
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                        color: Color(0xFF0B1E40),
                      ),
                    ),
                    Text(
                      'Mobile: ${customer['phone'] ?? ''}',
                      style: const TextStyle(fontSize: 12, color: Colors.black54),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _SummaryMetricCard(
                label: 'Total Loan Held',
                value: formatInr(asDouble(summary['totalLoanAmount'])),
                accent: const Color(0xFF0B1E40),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _SummaryMetricCard(
                label: 'Paid So Far',
                value: formatInr(asDouble(summary['totalPaid'])),
                accent: const Color(0xFF059669),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _SummaryMetricCard(
                label: 'Remaining Payable',
                value: formatInr(asDouble(summary['remainingBalance'])),
                accent: const Color(0xFFD97706),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildSectionHeader(String title) {
    return Text(
      title,
      style: const TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w800,
        color: Color(0xFF0B1E40),
      ),
    );
  }

  void _openPledgePrint(
    Map<String, dynamic> loan,
    Map<String, dynamic> customer,
    Map<String, dynamic> company,
    bool showPdfShare,
  ) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (_) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.88,
        maxChildSize: 0.96,
        minChildSize: 0.5,
        builder: (_, ctrl) => _PledgePrintSheet(
          scrollController: ctrl,
          loan: loan,
          customer: customer,
          company: company,
          showPdfShare: showPdfShare,
        ),
      ),
    );
  }

  void _openPaymentSheet(
    Map<String, dynamic> loan,
    Map<String, dynamic> company,
    bool showPdfShare,
  ) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (_) => _SchemePaymentSheet(
        api: widget.api,
        loan: loan,
        company: company,
        onPaid: (receipt) async {
          await widget.onRefresh(silent: false);
          if (mounted) {
            _showReceiptDialog(receipt, company, showPdfShare);
          }
        },
      ),
    );
  }

  void _showReceiptDialog(
    Map<String, dynamic> receipt,
    Map<String, dynamic> company,
    bool showPdfShare,
  ) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: const Row(
          children: [
            Icon(Icons.check_circle, color: Color(0xFF059669)),
            SizedBox(width: 8),
            Expanded(child: Text('Official Payment Receipt')),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              company['company_name']?.toString() ?? 'MRT Gold Gold Finance',
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            const Divider(),
            _kv('Receipt No', receipt['receipt_no']?.toString() ?? '-'),
            _kv('Pledge No', receipt['pledge_no']?.toString() ?? '-'),
            _kv('Payment Date', receipt['payment_date']?.toString() ?? '-'),
            _kv('Payment Type', receipt['payment_type']?.toString() ?? '-'),
            _kv('Amount Paid', formatInr(asDouble(receipt['amount_paid']))),
            _kv('Remaining Bal', formatInr(asDouble(receipt['remaining_balance']))),
            if ((receipt['transaction_ref'] ?? '').toString().isNotEmpty)
              _kv('UPI / Ref', receipt['transaction_ref'].toString()),
          ],
        ),
        actions: [
          if (showPdfShare)
            TextButton.icon(
              onPressed: () => CustomerPdfService.shareReceiptPdf(
                receipt: receipt,
                company: company,
              ),
              icon: const Icon(Icons.picture_as_pdf),
              label: const Text('Share PDF'),
            ),
          ElevatedButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Done'),
          ),
        ],
      ),
    );
  }
}

Widget _kv(String k, String v) {
  return Padding(
    padding: const EdgeInsets.symmetric(vertical: 3),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(k, style: const TextStyle(color: Colors.black54, fontSize: 12.5)),
        Flexible(
          child: Text(
            v,
            textAlign: TextAlign.end,
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
          ),
        ),
      ],
    ),
  );
}

class _SummaryMetricCard extends StatelessWidget {
  final String label;
  final String value;
  final Color accent;
  const _SummaryMetricCard({
    required this.label,
    required this.value,
    required this.accent,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 10.5, color: Colors.black54),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w800,
              color: accent,
            ),
          ),
        ],
      ),
    );
  }
}

class _LoanCard extends StatelessWidget {
  final Map<String, dynamic> loan;
  final Map<String, dynamic> customer;
  final Map<String, dynamic> company;
  final bool showNotices;
  final bool showPledgePrint;
  final bool showUpiPayment;
  final bool showPdfShare;
  final VoidCallback onOpenPledgePrint;
  final VoidCallback onOpenPayment;

  const _LoanCard({
    required this.loan,
    required this.customer,
    required this.company,
    required this.showNotices,
    required this.showPledgePrint,
    required this.showUpiPayment,
    required this.showPdfShare,
    required this.onOpenPledgePrint,
    required this.onOpenPayment,
  });

  @override
  Widget build(BuildContext context) {
    final status = (loan['status'] ?? 'active').toString().toLowerCase();
    final isClosed = status == 'closed' || status == 'released';
    final hasNotice = showNotices && loan['has_unpaid_overdue'] == true;
    final noticeType = loan['notice_type']?.toString();
    final repayments = (loan['repayments'] as List?) ?? [];

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: Colors.white,
      elevation: 1,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    loan['pledge_no']?.toString() ?? 'Pledge',
                    style: const TextStyle(
                      fontSize: 15.5,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF0B1E40),
                    ),
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: isClosed
                        ? const Color(0xFFECFDF5)
                        : const Color(0xFFEFF6FF),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    isClosed ? 'Closed / Released' : 'Active in Vault',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: isClosed
                          ? const Color(0xFF047857)
                          : const Color(0xFF1D4ED8),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${loan['item_summary'] ?? 'Gold Ornament'} • ${asDouble(loan['net_weight']).toStringAsFixed(2)}g (${loan['purity_karat'] ?? '22K'})',
              style: const TextStyle(fontSize: 12.5, color: Colors.black87),
            ),
            Text(
              'Scheme: ${loan['scheme_name'] ?? 'Standard'} (${loan['interest_rate_monthly'] ?? 1.5}%/mo) • Due: ${loan['due_date'] ?? '-'}',
              style: const TextStyle(fontSize: 11.5, color: Colors.black54),
            ),
            if (hasNotice) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: noticeType == 'auction'
                      ? const Color(0xFFFEF2F2)
                      : const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: noticeType == 'auction'
                        ? const Color(0xFFF87171)
                        : const Color(0xFFFBBF24),
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      noticeType == 'auction'
                          ? Icons.gavel
                          : Icons.notifications_active,
                      color: noticeType == 'auction'
                          ? const Color(0xFFB91C1C)
                          : const Color(0xFFB45309),
                      size: 20,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            noticeType == 'auction'
                                ? 'AUCTION NOTICE — OVERDUE ${loan['days_overdue'] ?? 0} DAYS'
                                : 'INTEREST DUE NOTICE',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 11.5,
                              color: noticeType == 'auction'
                                  ? const Color(0xFFB91C1C)
                                  : const Color(0xFF92400E),
                            ),
                          ),
                          Text(
                            noticeType == 'auction'
                                ? 'Immediate settlement of ${formatInr(asDouble(loan['settlement_amount']))} required to prevent auction.'
                                : 'Unpaid interest of ${formatInr(asDouble(loan['interest_due']))} is due. Please pay to keep account regular.',
                            style: const TextStyle(fontSize: 11.5),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFF8FAFC),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _LoanStat('Principal', formatInr(asDouble(loan['current_principal_balance']))),
                  _LoanStat('Interest Due', formatInr(asDouble(loan['interest_due']))),
                  _LoanStat('Settlement', formatInr(asDouble(loan['settlement_amount']))),
                ],
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                if (showPledgePrint)
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: onOpenPledgePrint,
                      icon: const Icon(Icons.receipt_long, size: 17),
                      label: const Text('Pledge Print'),
                    ),
                  ),
                if (showPledgePrint && showUpiPayment && !isClosed)
                  const SizedBox(width: 8),
                if (showUpiPayment && !isClosed)
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: onOpenPayment,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF059669),
                        foregroundColor: Colors.white,
                      ),
                      icon: const Icon(Icons.qr_code_2, size: 17),
                      label: const Text('Pay / UPI'),
                    ),
                  ),
              ],
            ),
            if (repayments.isNotEmpty) ...[
              const SizedBox(height: 6),
              ExpansionTile(
                tilePadding: EdgeInsets.zero,
                title: Text(
                  'Payment History & Bills (${repayments.length})',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                ),
                children: repayments.take(10).map((raw) {
                  final r = (raw as Map).cast<String, dynamic>();
                  return ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.check_circle_outline,
                        color: Color(0xFF059669), size: 18),
                    title: Text(
                      '${r['receipt_no'] ?? 'Receipt'} • ${formatInr(asDouble(r['total_paid'] ?? r['amount_paid']))}',
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
                    ),
                    subtitle: Text(
                      '${r['payment_date'] ?? ''} • ${r['payment_type'] ?? r['payment_mode'] ?? 'UPI'}',
                      style: const TextStyle(fontSize: 11.5),
                    ),
                    trailing: showPdfShare
                        ? IconButton(
                            icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                            tooltip: 'Share Receipt PDF',
                            onPressed: () => CustomerPdfService.shareReceiptPdf(
                              receipt: r,
                              company: company,
                            ),
                          )
                        : null,
                  );
                }).toList(),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _LoanStat extends StatelessWidget {
  final String label;
  final String value;
  const _LoanStat(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 10.5, color: Colors.black54)),
        Text(
          value,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w800,
            color: Color(0xFF0B1E40),
          ),
        ),
      ],
    );
  }
}

class _BranchContactCard extends StatelessWidget {
  final Map<String, dynamic> company;
  const _BranchContactCard({required this.company});

  @override
  Widget build(BuildContext context) {
    final name = company['company_name']?.toString() ?? 'MRT Gold Branch';
    final phone = company['phone']?.toString() ?? '';
    final address = company['address']?.toString() ?? '';
    if (phone.isEmpty && address.isEmpty) return const SizedBox.shrink();

    return Card(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'BRANCH CONTACT & DIRECTIONS',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                color: Color(0xFF64748B),
                letterSpacing: 0.6,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              name,
              style: const TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 14.5,
                color: Color(0xFF0B1E40),
              ),
            ),
            if (address.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(address, style: const TextStyle(fontSize: 12, color: Colors.black54)),
              ),
            const SizedBox(height: 10),
            Row(
              children: [
                if (phone.isNotEmpty)
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => launchUrl(Uri.parse('tel:$phone')),
                      icon: const Icon(Icons.call, size: 16),
                      label: Text(phone, overflow: TextOverflow.ellipsis),
                    ),
                  ),
                if (phone.isNotEmpty && address.isNotEmpty) const SizedBox(width: 8),
                if (address.isNotEmpty)
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: () => launchUrl(
                        Uri.parse('https://maps.google.com/?q=${Uri.encodeComponent('$name $address')}'),
                        mode: LaunchMode.externalApplication,
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF0B1E40),
                        foregroundColor: Colors.white,
                      ),
                      icon: const Icon(Icons.directions, size: 16),
                      label: const Text('Directions'),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _PledgePrintSheet extends StatelessWidget {
  final ScrollController scrollController;
  final Map<String, dynamic> loan;
  final Map<String, dynamic> customer;
  final Map<String, dynamic> company;
  final bool showPdfShare;

  const _PledgePrintSheet({
    required this.scrollController,
    required this.loan,
    required this.customer,
    required this.company,
    required this.showPdfShare,
  });

  @override
  Widget build(BuildContext context) {
    final items = (loan['items'] as List?) ?? [];
    final custPhoto = (loan['customer_photo_url'] ?? customer['photo_url'] ?? '').toString();
    final thumbPhoto = (loan['customer_thumb_url'] ?? customer['thumb_url'] ?? '').toString();
    final jewelPhoto = (loan['jewel_photo_url'] ?? '').toString();

    return ListView(
      controller: scrollController,
      padding: const EdgeInsets.all(16),
      children: [
        Center(
          child: Container(
            width: 40,
            height: 4,
            decoration: BoxDecoration(
              color: Colors.black26,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ),
        const SizedBox(height: 12),
        if (showPdfShare)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Align(
              alignment: Alignment.centerRight,
              child: ElevatedButton.icon(
                onPressed: () => CustomerPdfService.sharePledgePrint(
                  loan: loan,
                  customer: customer,
                  company: company,
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF0B1E40),
                  foregroundColor: Colors.white,
                ),
                icon: const Icon(Icons.picture_as_pdf, size: 17),
                label: const Text('Download / Share Pledge PDF'),
              ),
            ),
          ),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            border: Border.all(color: const Color(0xFFD97706), width: 1.5),
            borderRadius: BorderRadius.circular(14),
            color: Colors.white,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (loan['company_name'] ??
                                  company['company_name'] ??
                                  'MRT GOLD GOLD FINANCE')
                              .toString()
                              .toUpperCase(),
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                            color: Color(0xFF0B1E40),
                          ),
                        ),
                        if ((loan['company_address'] ?? company['address'] ?? '')
                            .toString()
                            .isNotEmpty)
                          Text(
                            (loan['company_address'] ?? company['address']).toString(),
                            style: const TextStyle(fontSize: 11, color: Colors.black54),
                          ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: const Color(0xFF0B1E40),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: const Text(
                      'CUSTOMER COPY',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
              const Divider(height: 18, color: Color(0xFFD97706)),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _TicketMeta('PLEDGE NO', loan['pledge_no']?.toString() ?? '-'),
                  _TicketMeta('DATE', loan['disbursement_date']?.toString() ?? '-'),
                  _TicketMeta('DUE DATE', loan['due_date']?.toString() ?? '-'),
                  _TicketMeta('VAULT', loan['vault_location']?.toString() ?? 'Vault-A'),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'BORROWER: ${customer['full_name'] ?? '-'} (${customer['customer_code'] ?? '-'})',
                          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Mobile: ${customer['phone'] ?? '-'}',
                          style: const TextStyle(fontSize: 11.5),
                        ),
                        if ((customer['address'] ?? '').toString().isNotEmpty)
                          Text(
                            '${customer['address']}, ${customer['city'] ?? ''}',
                            style: const TextStyle(fontSize: 11, color: Colors.black54),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  buildSmartImage(custPhoto, width: 46, height: 46, fallbackIcon: Icons.person),
                  const SizedBox(width: 6),
                  buildSmartImage(jewelPhoto, width: 46, height: 46, fallbackIcon: Icons.diamond),
                ],
              ),
              const Divider(height: 18),
              const Text(
                'PLEDGED GOLD ORNAMENTS',
                style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 6),
              if (items.isEmpty)
                Text(
                  '1. ${loan['item_summary'] ?? 'Gold Ornaments'} — Gross ${asDouble(loan['gross_weight']).toStringAsFixed(2)}g | Net ${asDouble(loan['net_weight']).toStringAsFixed(2)}g (${loan['purity_karat'] ?? '22K'})',
                  style: const TextStyle(fontSize: 12),
                )
              else
                ...List.generate(items.length, (idx) {
                  final it = (items[idx] as Map).cast<String, dynamic>();
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Text(
                      '${idx + 1}. ${it['item_name'] ?? it['description'] ?? 'Ornament'} — Gross ${asDouble(it['gross_weight_grams'] ?? it['gross_weight']).toStringAsFixed(2)}g | Net ${asDouble(it['net_weight_grams'] ?? it['net_weight']).toStringAsFixed(2)}g',
                      style: const TextStyle(fontSize: 12),
                    ),
                  );
                }),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFFFDE68A)),
                ),
                child: Column(
                  children: [
                    _kv('Scheme', '${loan['scheme_name'] ?? '-'} (${loan['interest_rate_monthly'] ?? 1.5}%/mo)'),
                    _kv('Interest Mode', (loan['interest_method'] ?? 'post').toString().toUpperCase()),
                    _kv('Sanctioned Loan', formatInr(asDouble(loan['loan_amount']))),
                    _kv('Net Cash Disbursed', formatInr(asDouble(loan['net_disbursed_amount']))),
                    _kv('Current Principal', formatInr(asDouble(loan['current_principal_balance']))),
                    _kv('Accrued Interest', formatInr(asDouble(loan['interest_due']))),
                    _kv('Full Settlement', formatInr(asDouble(loan['settlement_amount']))),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                '1. The borrower affirms unencumbered legal ownership of all pledged jewellery.\n'
                '2. Interest and repayment will be settled according to the selected scheme and terms.',
                style: TextStyle(fontSize: 10, color: Colors.black54),
              ),
              const SizedBox(height: 14),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Column(
                    children: [
                      buildSmartImage(thumbPhoto, width: 42, height: 42, fallbackIcon: Icons.fingerprint),
                      const SizedBox(height: 2),
                      const Text('Thumb', style: TextStyle(fontSize: 9, color: Colors.black54)),
                    ],
                  ),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      children: [
                        Divider(color: Colors.black45),
                        Text('Borrower Signature', style: TextStyle(fontSize: 10)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 14),
                  const Expanded(
                    child: Column(
                      children: [
                        Divider(color: Colors.black45),
                        Text('Authorized Signatory', style: TextStyle(fontSize: 10)),
                      ],
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _TicketMeta extends StatelessWidget {
  final String label;
  final String value;
  const _TicketMeta(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 9, color: Colors.black54)),
        Text(value, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
      ],
    );
  }
}

class _SchemePaymentSheet extends StatefulWidget {
  final CustomerApi api;
  final Map<String, dynamic> loan;
  final Map<String, dynamic> company;
  final Future<void> Function(Map<String, dynamic> receipt) onPaid;

  const _SchemePaymentSheet({
    required this.api,
    required this.loan,
    required this.company,
    required this.onPaid,
  });

  @override
  State<_SchemePaymentSheet> createState() => _SchemePaymentSheetState();
}

class _SchemePaymentSheetState extends State<_SchemePaymentSheet> {
  String _paymentType = 'interest_only';
  late String _paymentDate;
  late double _interestDue;
  late double _settlementAmount;
  late int _daysElapsed;
  String _calcNotes = '';
  bool _recalculating = false;
  late final TextEditingController _amountCtrl;
  final TextEditingController _refCtrl = TextEditingController();
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _paymentDate = DateTime.now().toIso8601String().split('T').first;
    _interestDue = asDouble(widget.loan['interest_due']);
    _settlementAmount = asDouble(widget.loan['settlement_amount']);
    _daysElapsed = asInt(widget.loan['days_elapsed']);
    _calcNotes = (widget.loan['calc_notes'] ?? '').toString();
    _amountCtrl = TextEditingController(text: _interestDue.round().toString());
  }

  @override
  void dispose() {
    _amountCtrl.dispose();
    _refCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickPaymentDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: DateTime.tryParse(_paymentDate) ?? now,
      firstDate: now.subtract(const Duration(days: 30)),
      lastDate: now.add(const Duration(days: 90)),
    );
    if (picked == null) return;
    final iso = picked.toIso8601String().split('T').first;
    setState(() {
      _paymentDate = iso;
      _recalculating = true;
      _error = null;
    });
    try {
      final res = await widget.api.calculateInterest(
        pledgeId: widget.loan['id'],
        paymentDate: iso,
      );
      if (mounted) {
        setState(() {
          _interestDue = asDouble(res['interest_due'], _interestDue);
          _settlementAmount = asDouble(res['settlement_amount'], _settlementAmount);
          _daysElapsed = asInt(res['total_days'], _daysElapsed);
          _calcNotes = (res['notes'] ?? _calcNotes).toString();
          _applySuggestedAmount();
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = 'Interest recalc failed: $e');
    } finally {
      if (mounted) setState(() => _recalculating = false);
    }
  }

  void _applySuggestedAmount() {
    if (_paymentType == 'interest_only') {
      _amountCtrl.text = _interestDue.round().toString();
    } else if (_paymentType == 'full_settlement') {
      _amountCtrl.text = _settlementAmount.round().toString();
    } else {
      final suggested = (_interestDue.round() + 1000)
          .clamp(100, _settlementAmount.round().clamp(100, 99999999));
      _amountCtrl.text = suggested.toString();
    }
  }

  void _selectType(String type) {
    setState(() {
      _paymentType = type;
      _applySuggestedAmount();
    });
  }

  Future<void> _launchUpiIntent(String upiId, String companyName, double amt) async {
    final uri = Uri(
      scheme: 'upi',
      host: 'pay',
      queryParameters: {
        'pa': upiId,
        'pn': companyName,
        'am': amt.toStringAsFixed(2),
        'cu': 'INR',
        'tn': 'Loan ${widget.loan['pledge_no'] ?? ''}',
      },
    );
    try {
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      }
    } catch (_) {
      // Proceed even if no UPI app is installed on emulator/test device
    }
  }

  Future<void> _submit() async {
    final amt = double.tryParse(_amountCtrl.text.trim()) ?? 0;
    if (amt <= 0) {
      setState(() => _error = 'Enter a valid payment amount.');
      return;
    }

    final upiId = (widget.loan['company_upi_id'] ??
            widget.company['upi_id'] ??
            'MRT Gold@upi')
        .toString();
    final compName = (widget.loan['company_name'] ??
            widget.company['company_name'] ??
            'MRT Gold Gold Finance')
        .toString();

    setState(() {
      _submitting = true;
      _error = null;
    });

    // Directly open UPI payment intent flow on Confirm Payment
    await _launchUpiIntent(upiId, compName, amt);

    try {
      final res = await widget.api.submitPayment(
        pledgeId: widget.loan['id'],
        paymentType: _paymentType,
        amountPaid: amt,
        transactionRef: _refCtrl.text.trim(),
        paymentDate: _paymentDate,
      );
      if (mounted) {
        Navigator.of(context).pop();
        final receipt =
            (res['receipt'] as Map?)?.cast<String, dynamic>() ?? <String, dynamic>{};
        await widget.onPaid(receipt);
      }
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final upiId = (widget.loan['company_upi_id'] ??
            widget.company['upi_id'] ??
            'MRT Gold@upi')
        .toString();
    final qrUrl = (widget.loan['company_qr_url'] ??
            widget.company['qr_code_url'] ??
            '')
        .toString();

    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 18,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Pay ${widget.loan['pledge_no']} (${widget.loan['scheme_name']})',
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: Color(0xFF0B1E40),
              ),
            ),
            const SizedBox(height: 8),
            InkWell(
              onTap: _pickPaymentDate,
              borderRadius: BorderRadius.circular(10),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFFBFDBFE)),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Payment Date: ${formatDmy(_paymentDate)} ($_daysElapsed days)',
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF1E3A8A),
                      ),
                    ),
                    _recalculating
                        ? const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.calendar_today,
                            size: 16, color: Color(0xFF1E3A8A)),
                  ],
                ),
              ),
            ),
            if (_calcNotes.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                _calcNotes,
                style: const TextStyle(fontSize: 11, color: Color(0xFF92400E)),
              ),
            ],
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('Interest'),
                  selected: _paymentType == 'interest_only',
                  onSelected: (_) => _selectType('interest_only'),
                ),
                ChoiceChip(
                  label: const Text('Part Amount'),
                  selected: _paymentType == 'part_principal',
                  onSelected: (_) => _selectType('part_principal'),
                ),
                ChoiceChip(
                  label: const Text('Settlement'),
                  selected: _paymentType == 'full_settlement',
                  onSelected: (_) => _selectType('full_settlement'),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFF8FAFC),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Column(
                children: [
                  buildSmartImage(qrUrl, width: 130, height: 130, fallbackIcon: Icons.qr_code_2),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Flexible(
                        child: Text(
                          'UPI ID: $upiId',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.copy, size: 18),
                        onPressed: () {
                          Clipboard.setData(ClipboardData(text: upiId));
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('UPI ID copied')),
                          );
                        },
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            if (_error != null) ...[
              Text(_error!, style: const TextStyle(color: Colors.red, fontSize: 12.5)),
              const SizedBox(height: 8),
            ],
            TextField(
              controller: _amountCtrl,
              keyboardType: TextInputType.number,
              readOnly: _paymentType == 'full_settlement',
              decoration: InputDecoration(
                labelText: 'Amount (₹)',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _refCtrl,
              decoration: InputDecoration(
                labelText: 'UPI Transaction Ref / UTR (optional)',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
            const SizedBox(height: 14),
            SizedBox(
              height: 46,
              child: ElevatedButton.icon(
                onPressed: _submitting ? null : _submit,
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF059669),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                icon: const Icon(Icons.account_balance_wallet),
                label: _submitting
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: Colors.white),
                      )
                    : const Text(
                        'Confirm Payment via UPI',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _GoldLoanCalculatorSection extends StatefulWidget {
  final Map<String, dynamic> rates;
  final List<dynamic> schemes;
  const _GoldLoanCalculatorSection({required this.rates, required this.schemes});

  @override
  State<_GoldLoanCalculatorSection> createState() =>
      _GoldLoanCalculatorSectionState();
}

class _GoldLoanCalculatorSectionState extends State<_GoldLoanCalculatorSection> {
  final _weightCtrl = TextEditingController(text: '10');
  String _purity = '22K';
  int _selectedSchemeIdx = 0;

  @override
  void dispose() {
    _weightCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final weight = double.tryParse(_weightCtrl.text.trim()) ?? 0;
    final r24 = asDouble(widget.rates['rate24k'], 7850);
    final r22 = asDouble(widget.rates['rate22k'], 7200);
    final r18 = asDouble(widget.rates['rate18k'], 5890);

    final ratePerGram = _purity == '24K'
        ? r24
        : _purity == '22K'
            ? r22
            : _purity == '20K'
                ? (r22 * 20 / 22)
                : r18;

    final schemeList = widget.schemes.isNotEmpty
        ? widget.schemes
        : [
            {'scheme_name': 'Standard Monthly (75% LTV)', 'ltv_percent': 75, 'interest_rate_monthly': 1.5}
          ];
    final safeIdx = _selectedSchemeIdx.clamp(0, schemeList.length - 1);
    final scheme = (schemeList[safeIdx] as Map).cast<String, dynamic>();
    final ltv = asDouble(scheme['ltv_percent'], 75);
    final monthlyPct = asDouble(scheme['interest_rate_monthly'], 1.5);

    final marketValue = weight * ratePerGram;
    final eligibleLoan = marketValue * (ltv / 100);
    final monthlyInt = eligibleLoan * (monthlyPct / 100);

    return Card(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Gold Loan Eligibility Calculator',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: Color(0xFF0B1E40),
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Estimate eligible loan amount & monthly interest using live bullion rates.',
              style: TextStyle(fontSize: 12, color: Colors.black54),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _weightCtrl,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: 'Net Gold Weight (grams)',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _purity,
              decoration: InputDecoration(
                labelText: 'Gold Purity',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
              items: const [
                DropdownMenuItem(value: '24K', child: Text('24K (999)')),
                DropdownMenuItem(value: '22K', child: Text('22K (916)')),
                DropdownMenuItem(value: '20K', child: Text('20K (833)')),
                DropdownMenuItem(value: '18K', child: Text('18K (750)')),
              ],
              onChanged: (v) => setState(() => _purity = v ?? '22K'),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<int>(
              initialValue: safeIdx,
              decoration: InputDecoration(
                labelText: 'Loan Scheme',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
              items: List.generate(schemeList.length, (i) {
                final s = (schemeList[i] as Map).cast<String, dynamic>();
                return DropdownMenuItem(
                  value: i,
                  child: Text(
                    '${s['scheme_name']} (${s['interest_rate_monthly']}%/mo)',
                    overflow: TextOverflow.ellipsis,
                  ),
                );
              }),
              onChanged: (v) => setState(() => _selectedSchemeIdx = v ?? 0),
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFF0B1E40),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Column(
                children: [
                  _calcRow('Applied Rate ($_purity)', '${formatInr(ratePerGram)} / g'),
                  _calcRow('Estimated Gold Value', formatInr(marketValue)),
                  _calcRow('Scheme LTV', '${ltv.toStringAsFixed(0)}%'),
                  const Divider(color: Colors.white24),
                  _calcRow('Eligible Loan Amount', formatInr(eligibleLoan), highlight: true),
                  _calcRow('Est. Monthly Interest ($monthlyPct%)', formatInr(monthlyInt)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _calcRow(String k, String v, {bool highlight = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            k,
            style: TextStyle(
              color: highlight ? Colors.white : Colors.white70,
              fontSize: highlight ? 13.5 : 12,
              fontWeight: highlight ? FontWeight.w700 : FontWeight.normal,
            ),
          ),
          Text(
            v,
            style: TextStyle(
              color: highlight ? const Color(0xFFFBBF24) : Colors.white,
              fontSize: highlight ? 17 : 13,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _RequestLoanSection extends StatefulWidget {
  final CustomerApi api;
  final List<dynamic> loans;
  final List<dynamic> requests;
  final bool allowPartRelease;
  final Future<void> Function() onSubmitted;

  const _RequestLoanSection({
    required this.api,
    required this.loans,
    required this.requests,
    required this.allowPartRelease,
    required this.onSubmitted,
  });

  @override
  State<_RequestLoanSection> createState() => _RequestLoanSectionState();
}

class _RequestLoanSectionState extends State<_RequestLoanSection> {
  final _amountCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _weightCtrl = TextEditingController();
  final _pledgeNoCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();
  bool _wantsPartRelease = false;
  bool _submitting = false;

  @override
  void dispose() {
    _amountCtrl.dispose();
    _descCtrl.dispose();
    _weightCtrl.dispose();
    _pledgeNoCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final amt = double.tryParse(_amountCtrl.text.trim()) ?? 0;
    final wt = double.tryParse(_weightCtrl.text.trim()) ?? 0;
    if (!_wantsPartRelease && amt <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Enter requested amount or select Part Jewel Release.'),
        ),
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      await widget.api.submitLoanRequest(
        requestedAmount: amt,
        jewelDescription: _descCtrl.text,
        estimatedWeightGrams: wt,
        wantsPartRelease: widget.allowPartRelease && _wantsPartRelease,
        pledgeNo: _pledgeNoCtrl.text,
        notes: _notesCtrl.text,
      );
      _amountCtrl.clear();
      _descCtrl.clear();
      _weightCtrl.clear();
      _pledgeNoCtrl.clear();
      _notesCtrl.clear();
      setState(() => _wantsPartRelease = false);
      await widget.onSubmitted();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Request sent to shop queue.')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: Color(0xFFE2E8F0)),
          ),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Request New Loan / Jewel Service',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF0B1E40),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _amountCtrl,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(
                    labelText: 'Requested Loan Amount (₹)',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _descCtrl,
                  decoration: InputDecoration(
                    labelText: 'Jewel Description (e.g. 22K Bangles)',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _weightCtrl,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(
                    labelText: 'Estimated Weight (grams)',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                ),
                if (widget.allowPartRelease) ...[
                  const SizedBox(height: 8),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _wantsPartRelease,
                    onChanged: (v) => setState(() => _wantsPartRelease = v == true),
                    title: const Text(
                      'Request Part Jewel Release',
                      style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                    ),
                    subtitle: const Text(
                      'Check if you want to release a specific ornament from an active packet.',
                      style: TextStyle(fontSize: 11.5),
                    ),
                  ),
                  if (_wantsPartRelease) ...[
                    TextField(
                      controller: _pledgeNoCtrl,
                      decoration: InputDecoration(
                        labelText: 'Existing Pledge No (e.g. PKT-2026-0001)',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
                TextField(
                  controller: _notesCtrl,
                  maxLines: 2,
                  decoration: InputDecoration(
                    labelText: 'Notes for Branch Staff (optional)',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                ),
                const SizedBox(height: 14),
                SizedBox(
                  height: 46,
                  child: ElevatedButton.icon(
                    onPressed: _submitting ? null : _submit,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF0B1E40),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    icon: const Icon(Icons.send),
                    label: Text(_submitting ? 'Submitting...' : 'Submit Request'),
                  ),
                ),
              ],
            ),
          ),
        ),
        if (widget.requests.isNotEmpty) ...[
          const SizedBox(height: 16),
          const Text(
            'Recent Requests',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: Color(0xFF0B1E40),
            ),
          ),
          const SizedBox(height: 8),
          ...widget.requests.map((raw) {
            final rq = (raw as Map).cast<String, dynamic>();
            return Card(
              color: Colors.white,
              margin: const EdgeInsets.only(bottom: 8),
              child: ListTile(
                title: Text(
                  '${rq['request_no'] ?? 'REQ'} • ${rq['wants_part_release'] == true ? 'Part Jewel Release' : formatInr(asDouble(rq['requested_amount']))}',
                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                ),
                subtitle: Text(
                  '${rq['jewel_description'] ?? ''} • Status: ${rq['status'] ?? 'Pending Review'}',
                  style: const TextStyle(fontSize: 12),
                ),
              ),
            );
          }),
        ],
      ],
    );
  }
}
