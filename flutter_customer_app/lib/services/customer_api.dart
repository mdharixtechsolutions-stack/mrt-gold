import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class CustomerApiException implements Exception {
  final String message;
  final int statusCode;
  final bool needsPasswordSetup;

  CustomerApiException(
    this.message, {
    this.statusCode = 0,
    this.needsPasswordSetup = false,
  });

  @override
  String toString() => message;
}

class CustomerApi {
  static const String baseUrl =
      'https://pledge360.harixtechsolutions.com/api/customer-app';
  static const String _tokenKey = 'pledge360_customer_token';
  static const String _phoneKey = 'pledge360_customer_phone';
  static const String _dashboardCacheKey = 'pledge360_customer_dashboard_cache';

  Future<String?> getToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_tokenKey);
  }

  Future<String?> getSavedPhone() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_phoneKey);
  }

  Future<void> saveSession(String token, String phone) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, token);
    await prefs.setString(_phoneKey, phone);
  }

  Future<void> clearSession() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    await prefs.remove(_dashboardCacheKey);
  }

  Future<void> saveCachedDashboard(Map<String, dynamic> data) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_dashboardCacheKey, jsonEncode(data));
  }

  Future<Map<String, dynamic>?> getCachedDashboard() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_dashboardCacheKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return decoded;
      }
    } catch (_) {}
    return null;
  }

  Map<String, String> _headers([String? token]) {
    final h = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (token != null && token.isNotEmpty) {
      h['Authorization'] = 'Bearer $token';
    }
    return h;
  }

  dynamic _decodeResponse(http.Response res) {
    Map<String, dynamic> body = {};
    try {
      final decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic>) {
        body = decoded;
      }
    } catch (_) {
      // Non-JSON response
    }

    if (res.statusCode >= 200 && res.statusCode < 300) {
      return body;
    }

    final msg = (body['error'] ??
            body['message'] ??
            'Request failed (${res.statusCode})')
        .toString();
    final needsSetup = body['needs_password_setup'] == true;
    throw CustomerApiException(
      msg,
      statusCode: res.statusCode,
      needsPasswordSetup: needsSetup,
    );
  }

  Future<Map<String, dynamic>> getConfig() async {
    final res = await http
        .get(Uri.parse('$baseUrl/config'), headers: _headers())
        .timeout(const Duration(seconds: 15));
    return _decodeResponse(res) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> login({
    required String phone,
    required String password,
  }) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/auth/login'),
          headers: _headers(),
          body: jsonEncode({'phone': phone.trim(), 'password': password}),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final token = data['token']?.toString();
    if (token != null && token.isNotEmpty) {
      await saveSession(token, phone.trim());
    }
    return data;
  }

  Future<Map<String, dynamic>> setupPassword({
    required String phone,
    required String password,
  }) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/auth/setup-password'),
          headers: _headers(),
          body: jsonEncode({'phone': phone.trim(), 'password': password}),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final token = data['token']?.toString();
    if (token != null && token.isNotEmpty) {
      await saveSession(token, phone.trim());
    }
    return data;
  }

  Future<Map<String, dynamic>> getDashboard() async {
    final token = await getToken();
    if (token == null || token.isEmpty) {
      throw CustomerApiException('Not authenticated', statusCode: 401);
    }
    final res = await http
        .get(Uri.parse('$baseUrl/dashboard'), headers: _headers(token))
        .timeout(const Duration(seconds: 20));
    if (res.statusCode == 401 || res.statusCode == 403) {
      await clearSession();
    }
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final cfg = (data['config'] as Map?)?.cast<String, dynamic>();
    if (cfg == null || cfg['offline_cache'] != false) {
      await saveCachedDashboard(data);
    }
    return data;
  }

  Future<Map<String, dynamic>> calculateInterest({
    required dynamic pledgeId,
    required String paymentDate,
  }) async {
    final token = await getToken();
    if (token == null || token.isEmpty) {
      throw CustomerApiException('Not authenticated', statusCode: 401);
    }
    final uri = Uri.parse('$baseUrl/calculate-interest').replace(
      queryParameters: {
        'pledge_id': pledgeId.toString(),
        'payment_date': paymentDate,
      },
    );
    final res = await http
        .get(uri, headers: _headers(token))
        .timeout(const Duration(seconds: 15));
    return _decodeResponse(res) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> submitLoanRequest({
    required double requestedAmount,
    required String jewelDescription,
    required double estimatedWeightGrams,
    required bool wantsPartRelease,
    String? pledgeNo,
    String? notes,
  }) async {
    final token = await getToken();
    if (token == null || token.isEmpty) {
      throw CustomerApiException('Not authenticated', statusCode: 401);
    }
    final res = await http
        .post(
          Uri.parse('$baseUrl/loan-request'),
          headers: _headers(token),
          body: jsonEncode({
            'requested_amount': requestedAmount,
            'jewel_description': jewelDescription.trim(),
            'estimated_weight_grams': estimatedWeightGrams,
            'wants_part_release': wantsPartRelease,
            'pledge_no': pledgeNo?.trim() ?? '',
            'notes': notes?.trim() ?? '',
          }),
        )
        .timeout(const Duration(seconds: 20));
    return _decodeResponse(res) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> submitPayment({
    required dynamic pledgeId,
    required String paymentType,
    required double amountPaid,
    required String transactionRef,
    String? paymentDate,
  }) async {
    final token = await getToken();
    if (token == null || token.isEmpty) {
      throw CustomerApiException('Not authenticated', statusCode: 401);
    }
    final res = await http
        .post(
          Uri.parse('$baseUrl/pay'),
          headers: _headers(token),
          body: jsonEncode({
            'pledge_id': pledgeId,
            'payment_type': paymentType,
            'amount_paid': amountPaid,
            'transaction_ref': transactionRef.trim(),
            if (paymentDate != null && paymentDate.isNotEmpty)
              'payment_date': paymentDate,
          }),
        )
        .timeout(const Duration(seconds: 20));
    return _decodeResponse(res) as Map<String, dynamic>;
  }
}
