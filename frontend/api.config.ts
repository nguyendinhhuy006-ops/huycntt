// Cổng backend khớp cấu hình mặc định trong backend/VanBan.
export const defaultBackendUrl = 'http://127.0.0.1:3001';

// Trình duyệt gọi cùng origin để cookie phiên đi theo yêu cầu.
// Vite chuyển tiếp /api tới backend khi chạy dev và preview.
export const apiProxyPath = '/api';
export const workspaceApiPath = apiProxyPath + '/v1/workspace';
