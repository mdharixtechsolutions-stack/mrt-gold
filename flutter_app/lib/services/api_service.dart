import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ApiService {
  static const String baseUrl = 'https://pledge360.harixtechsolutions.com/api';
  static const String _tokenKey = 'pledge360_flutter_token';
  static const String _userKey = 'pledge360_flutter_user';

  String? _token;
  Map<String, dynamic>? _user;

  String? get token => _token;
  Map<String, dynamic>? get user => _user;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString(_tokenKey);
    final rawUser = prefs.getString(_userKey);
    if (rawUser != null && rawUser.isNotEmpty) {
      try {
        _user = jsonDecode(rawUser) as Map<String, dynamic>;
      } catch (_) {
        _user = null;
      }
    }
  }

  Map<String, String> _headers({bool jsonBody = false}) {
    final headers = <String, String>{
      'Accept': 'application/json',
    };
    if (jsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (_token != null && _token!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_token';
    }
    return headers;
  }

  Future<Map<String, dynamic>> login({
    required String username,
    required String password,
    int? branchId,
    bool rememberMe = true,
  }) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/auth/login'),
          headers: _headers(jsonBody: true),
          body: jsonEncode({
            'username': username.trim(),
            'password': password,
            'branch_id': ?branchId,
            'rememberMe': rememberMe,
            'source': 'flutter_android',
          }),
        )
        .timeout(const Duration(seconds: 20));

    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) {
      throw Exception(data['error'] ?? data['message'] ?? 'Login failed');
    }

    _token = data['token']?.toString();
    _user = data['user'] is Map<String, dynamic>
        ? data['user'] as Map<String, dynamic>
        : null;

    final prefs = await SharedPreferences.getInstance();
    if (_token != null) {
      await prefs.setString(_tokenKey, _token!);
    }
    if (_user != null) {
      await prefs.setString(_userKey, jsonEncode(_user));
    }
    return data;
  }

  Future<Map<String, dynamic>?> fetchMe() async {
    if (_token == null || _token!.isEmpty) return null;
    final res = await http
        .get(Uri.parse('$baseUrl/auth/me'), headers: _headers())
        .timeout(const Duration(seconds: 12));
    if (res.statusCode == 401) {
      await logout();
      return null;
    }
    if (res.statusCode >= 400) return _user;
    final data = _decodeMap(res.body);
    if (data['user'] is Map<String, dynamic>) {
      _user = data['user'] as Map<String, dynamic>;
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_userKey, jsonEncode(_user));
    }
    return _user;
  }

  Future<void> logout() async {
    try {
      await http
          .post(Uri.parse('$baseUrl/auth/logout'), headers: _headers())
          .timeout(const Duration(seconds: 6));
    } catch (_) {}
    _token = null;
    _user = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    await prefs.remove(_userKey);
  }

  Future<Map<String, dynamic>> getStats() async {
    final res = await http
        .get(Uri.parse('$baseUrl/stats'), headers: _headers())
        .timeout(const Duration(seconds: 15));
    if (res.statusCode >= 400) throw Exception('Failed to load stats');
    return _decodeMap(res.body);
  }

  Future<Map<String, dynamic>> getGoldRates() async {
    final res = await http
        .get(Uri.parse('$baseUrl/pledges/gold-rates'), headers: _headers())
        .timeout(const Duration(seconds: 12));
    if (res.statusCode >= 400) throw Exception('Failed to load gold rates');
    return _decodeMap(res.body);
  }

  Future<List<Map<String, dynamic>>> getCustomers({String search = ''}) async {
    final uri = Uri.parse(
      '$baseUrl/customers${search.trim().isNotEmpty ? '?search=${Uri.encodeComponent(search.trim())}' : ''}',
    );
    final res = await http
        .get(uri, headers: _headers())
        .timeout(const Duration(seconds: 15));
    if (res.statusCode >= 400) throw Exception('Failed to load customers');
    return _decodeList(res.body);
  }

  Future<Map<String, dynamic>> createCustomer(Map<String, dynamic> payload) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/customers'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) {
      throw Exception(data['error'] ?? 'Could not create customer');
    }
    return data;
  }

  Future<List<Map<String, dynamic>>> getPledges() async {
    final res = await http
        .get(Uri.parse('$baseUrl/pledges'), headers: _headers())
        .timeout(const Duration(seconds: 15));
    if (res.statusCode >= 400) throw Exception('Failed to load pledges');
    return _decodeList(res.body);
  }

  Future<Map<String, dynamic>> collectPayment(
    Map<String, dynamic> payload,
  ) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/repayments'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) {
      throw Exception(data['error'] ?? 'Payment failed');
    }
    return data;
  }

  Future<Map<String, dynamic>> getRepledges() async {
    final res = await http
        .get(Uri.parse('$baseUrl/repledges'), headers: _headers())
        .timeout(const Duration(seconds: 15));
    if (res.statusCode >= 400) throw Exception('Failed to load repledges');
    return _decodeMap(res.body);
  }

  Future<Map<String, dynamic>> updateGoldRates(Map<String, dynamic> payload) async {
    final res = await http
        .put(
          Uri.parse('$baseUrl/pledges/gold-rates'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Failed to update rates');
    return data;
  }

  Future<Map<String, dynamic>> updateCustomer(dynamic id, Map<String, dynamic> payload) async {
    final res = await http
        .put(
          Uri.parse('$baseUrl/customers/$id'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Failed to update client');
    return data;
  }

  Future<void> deleteCustomer(dynamic id) async {
    final res = await http
        .delete(Uri.parse('$baseUrl/customers/$id'), headers: _headers())
        .timeout(const Duration(seconds: 15));
    if (res.statusCode >= 400) {
      final data = _decodeMap(res.body);
      throw Exception(data['error'] ?? 'Failed to delete client');
    }
  }

  Future<List<Map<String, dynamic>>> getSchemes() async {
    final res = await http.get(Uri.parse('$baseUrl/schemes'), headers: _headers()).timeout(const Duration(seconds: 12));
    return res.statusCode >= 400 ? [] : _decodeList(res.body);
  }

  Future<List<Map<String, dynamic>>> getLocations() async {
    final res = await http.get(Uri.parse('$baseUrl/locations'), headers: _headers()).timeout(const Duration(seconds: 12));
    return res.statusCode >= 400 ? [] : _decodeList(res.body);
  }

  Future<List<Map<String, dynamic>>> getAssociates() async {
    final res = await http.get(Uri.parse('$baseUrl/associates'), headers: _headers()).timeout(const Duration(seconds: 12));
    return res.statusCode >= 400 ? [] : _decodeList(res.body);
  }

  Future<List<Map<String, dynamic>>> getJewels() async {
    final res = await http.get(Uri.parse('$baseUrl/jewels'), headers: _headers()).timeout(const Duration(seconds: 12));
    return res.statusCode >= 400 ? [] : _decodeList(res.body);
  }

  Future<List<Map<String, dynamic>>> getBranches() async {
    final res = await http.get(Uri.parse('$baseUrl/masters/branches'), headers: _headers()).timeout(const Duration(seconds: 12));
    return res.statusCode >= 400 ? [] : _decodeList(res.body);
  }

  Future<List<Map<String, dynamic>>> getStaff() async {
    final res = await http.get(Uri.parse('$baseUrl/staff'), headers: _headers()).timeout(const Duration(seconds: 12));
    return res.statusCode >= 400 ? [] : _decodeList(res.body);
  }

  Future<List<Map<String, dynamic>>> getRepayments() async {
    final res = await http.get(Uri.parse('$baseUrl/repayments'), headers: _headers()).timeout(const Duration(seconds: 15));
    return res.statusCode >= 400 ? [] : _decodeList(res.body);
  }

  Future<Map<String, dynamic>> getAccounts() async {
    final res = await http.get(Uri.parse('$baseUrl/accounts'), headers: _headers()).timeout(const Duration(seconds: 15));
    return res.statusCode >= 400 ? {} : _decodeMap(res.body);
  }

  Future<Map<String, dynamic>> createVoucher(Map<String, dynamic> payload) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/accounts/vouchers'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Failed to save voucher');
    return data;
  }

  Future<Map<String, dynamic>> createPledge(Map<String, dynamic> payload) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/pledges'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 20));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Failed to create pledge');
    return data;
  }

  Future<Map<String, dynamic>> topUpPledge(dynamic id, Map<String, dynamic> payload) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/pledges/$id/topup'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Top-up failed');
    return data;
  }

  Future<Map<String, dynamic>> createRepledge(Map<String, dynamic> payload) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/repledges'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Repledge failed');
    return data;
  }

  Future<Map<String, dynamic>> repledgePayment(dynamic id, Map<String, dynamic> payload) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/repledges/$id/payment'),
          headers: _headers(jsonBody: true),
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Bank payment failed');
    return data;
  }

  Future<Map<String, dynamic>> releaseRepledge(dynamic id) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/repledges/$id/release'),
          headers: _headers(jsonBody: true),
          body: jsonEncode({'release_date': DateTime.now().toIso8601String().split('T').first}),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res.body);
    if (res.statusCode >= 400) throw Exception(data['error'] ?? 'Release failed');
    return data;
  }

  Map<String, dynamic> _decodeMap(String body) {
    if (body.trim().isEmpty) return {};
    final decoded = jsonDecode(body);
    if (decoded is Map<String, dynamic>) return decoded;
    return {};
  }

  List<Map<String, dynamic>> _decodeList(String body) {
    if (body.trim().isEmpty) return [];
    final decoded = jsonDecode(body);
    if (decoded is List) {
      return decoded.whereType<Map<String, dynamic>>().toList();
    }
    return [];
  }
}
