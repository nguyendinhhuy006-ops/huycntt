import { workspaceApiPath } from '../../api.config';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

interface RequestOptions {
  method: HttpMethod;
  body?: unknown;
  idempotencyKey?: string;
}

interface ApiResponse<T> {
  data?: T;
  error?: { message?: string; code?: string };
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

let csrfToken = '';

// Backend trả token CSRF cùng workspace ở lần tải và sau khi đăng nhập.
export function setCsrfToken(token: string): void {
  csrfToken = token;
}

export async function request<T>(
  path: string,
  { method, body, idempotencyKey }: RequestOptions,
): Promise<T> {
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (method !== 'GET') headers.set('X-CSRF-Token', csrfToken);
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);

  let response: Response;
  try {
    response = await fetch(workspaceApiPath + path, {
      method,
      credentials: 'include',
      signal: AbortSignal.timeout(20_000),
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    const message =
      method === 'GET'
        ? 'Không kết nối được máy chủ. Kiểm tra backend rồi thử lại.'
        : 'Chưa xác nhận được kết quả lưu. Hãy làm mới và kiểm tra dữ liệu trước khi thử lại.';
    throw new ApiError(message, 0, 'CONNECTION_FAILED');
  }

  const result: ApiResponse<T> | null = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      result?.error?.message ||
        'Không thể kết nối máy chủ. Thay đổi chưa được lưu.',
      response.status,
      result?.error?.code,
    );
  }
  if (!result || result.data === undefined) {
    throw new ApiError(
      'Phản hồi máy chủ không hợp lệ. Kiểm tra cấu hình kết nối API.',
      502,
      'INVALID_RESPONSE',
    );
  }
  return result.data;
}
