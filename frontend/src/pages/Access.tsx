import type { Database, Role } from '../domain/domain';
import { roles } from '../domain/domain';
import { canAccess } from '../domain/auth';
import { Header } from '../components/UI';
const pages = [
  ['dashboard', 'Tổng quan'],
  ['assets', 'Thiết bị'],
  ['loans', 'Mượn / trả'],
  ['rooms', 'Phòng học'],
  ['categories', 'Loại thiết bị'],
  ['suppliers', 'Nhà cung cấp'],
  ['maintenance', 'Bảo trì thiết bị'],
  ['reports', 'Thống kê & báo cáo'],
  ['people', 'Nhân sự & tài khoản'],
  ['permissions', 'Phân quyền actor'],
  ['assistant', 'Trợ lý AI'],
  ['notifications', 'Thông báo'],
];
export default function Access({ db }: { db: Database }) {
  return (
    <>
      <Header
        title="Phân quyền actor"
        eyebrow="HỆ THỐNG / QUYỀN TRUY CẬP"
        description="Quyền được xác định từ vai trò trong hồ sơ nhân sự của tài khoản đăng nhập."
        actions={
          <a className="button" href="#/people">
            Quản lý vai trò nhân sự
          </a>
        }
      />
      <div className="stats-grid">
        {(Object.keys(roles) as Role[]).map((r) => (
          <article className="stat-card" key={r}>
            <div className="stat-top">{roles[r]}</div>
            <strong className="stat-number">
              {db.people.filter((p) => p.role === r && p.enabled).length}
            </strong>
            <p className="stat-note">
              {r === 'admin'
                ? 'Toàn bộ chức năng, quản lý nhân sự và vai trò'
                : r === 'staff'
                  ? 'Quản lý vận hành, không chỉnh sửa tài khoản'
                  : 'Tra cứu, phiếu mượn, yêu cầu bảo trì và trợ lý cá nhân'}
            </p>
          </article>
        ))}
      </div>
      <section className="card">
        <div className="card-title">
          <div>
            <h2>Ma trận quyền theo vai trò</h2>
            <p>Áp dụng thống nhất cho menu và đường dẫn trực tiếp</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>Chức năng</th>
                {Object.values(roles).map((r) => (
                  <th key={r}>{r}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pages.map(([key, title]) => (
                <tr key={key}>
                  <td data-label="Chức năng">
                    <strong>{title}</strong>
                  </td>
                  {(Object.keys(roles) as Role[]).map((r) => (
                    <td data-label={roles[r]} key={r}>
                      <span
                        className={
                          'badge ' + (canAccess(r, key) ? 'green' : 'gray')
                        }
                      >
                        {canAccess(r, key)
                          ? 'Được truy cập'
                          : 'Không được truy cập'}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card padded" style={{ marginTop: 24 }}>
        <h2>Quyền thao tác và phạm vi dữ liệu</h2>
        <p className="section-note">
          Quản trị viên quản lý hồ sơ nhân sự, khóa tài khoản và thay đổi vai
          trò; không được tự khóa hoặc đổi vai trò đang sử dụng. Trong bảo trì,
          quản trị viên chọn giao nhân viên sửa nội bộ hoặc gửi đơn vị ngoài.
          Nhân viên nhận phiếu có thể tự sửa hoặc chuyển đơn vị kèm lý do nếu
          không xử lý được. Chỉ người được giao được thao tác; admin chỉ theo
          dõi/giao nhận khi chính mình phụ trách phiếu gửi ngoài. Mỗi tài khoản
          chỉ đọc thông báo của mình. Nhân viên thiết bị xử lý tài sản, danh
          mục, phòng học, duyệt / bàn giao / nhận trả và bảo trì.
        </p>
        <p className="section-note">
          Giảng viên gửi và theo dõi yêu cầu bảo trì của mình; không tự tiếp
          nhận, phân công hoặc nghiệm thu. Giảng viên chỉ xem phiếu mượn của
          mình, tạo yêu cầu mượn và hủy phiếu của mình trước bàn giao; không
          duyệt phiếu, sửa tài sản hoặc xem lịch sử mượn của người khác. Trợ lý
          dùng cùng phạm vi dữ liệu.
        </p>
        <p className="section-note">
          Khi kết nối hệ thống, máy chủ xác thực phiên và kiểm tra quyền trên
          từng thao tác.
        </p>
      </section>
    </>
  );
}
