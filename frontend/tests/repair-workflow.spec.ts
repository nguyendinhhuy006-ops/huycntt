import {test,expect,type Page} from '@playwright/test';
async function login(page:Page,user:string){await page.goto('/#/login');await page.getByLabel('Tài khoản',{exact:true}).fill(user);await page.getByLabel('Mật khẩu',{exact:true}).fill('Demo@123');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();}
async function logout(page:Page){await page.getByRole('button',{name:'Đăng xuất demo'}).click();}
async function create(page:Page,title:string,mode='internal',assignee='ND-02'){
  await page.goto('/#/maintenance');await page.getByRole('button',{name:'Lập phiếu bảo trì',exact:true}).click();
  await page.getByRole('combobox',{name:'Thiết bị *',exact:true}).selectOption('TB-001');await page.getByLabel('Nội dung công việc *').fill(title);await page.getByLabel('Ngày dự kiến *').fill('2026-11-15');
  await page.getByRole('combobox',{name:'Hướng xử lý'}).selectOption(mode);
  await page.getByRole('combobox',{name:mode==='internal'?'Nhân viên sửa chữa *':'Nhân viên theo dõi *',exact:true}).selectOption(assignee);
  if(mode==='external'){await page.getByRole('combobox',{name:'Đơn vị sửa chữa *',exact:true}).selectOption('NCC-01');await page.getByLabel('Ngày dự kiến nhận lại *').fill('2099-12-31');}
  else {await expect(page.getByRole('combobox',{name:'Đơn vị sửa chữa *',exact:true})).toHaveCount(0);await expect(page.getByRole('combobox',{name:'Nhân viên sửa chữa *',exact:true}).locator('option')).not.toContainText(['Nguyễn Đình Huy']);}
  await page.getByRole('button',{name:'Lưu phiếu bảo trì'}).click();
}
test('giao nhân viên sửa nội bộ, nhận việc từ thông báo và hoàn tất',async({page})=>{
  const title='Kiểm tra dây nguồn nội bộ';await login(page,'admin');await create(page,title);
  const row=page.locator('.maintenance-table tbody tr').filter({hasText:title});await expect(row).toContainText('Chờ nhận phiếu');await expect(row.getByRole('button',{name:'Bắt đầu sửa nội bộ',exact:true})).toHaveCount(0);
  await logout(page);await login(page,'staff');await page.goto('/#/notifications');await expect(page.locator('.notification-row')).toContainText(['Giao phiếu bảo trì']);
  await page.getByRole('button',{name:'Mở phiếu liên quan'}).click();await expect(page.getByRole('dialog')).toContainText(title);await page.getByRole('button',{name:'Đóng biểu mẫu'}).click();
  await row.getByRole('button',{name:'Nhận phiếu',exact:true}).click();await row.getByRole('button',{name:'Bắt đầu sửa nội bộ',exact:true}).click();await expect(row).toContainText('Đang sửa nội bộ');
  await page.goto('/#/assets/TB-001');await expect(page.getByRole('button',{name:/Lập yêu cầu mượn/})).toBeDisabled();await page.goto('/#/maintenance');
  await row.getByRole('button',{name:'Hoàn tất sửa nội bộ',exact:true}).click();await page.getByLabel('Kết quả nghiệm thu *').fill('Đã thay đầu nối, chạy thử đạt');await page.getByRole('button',{name:'Xác nhận nghiệm thu'}).click();await expect(row).toContainText('Hoàn tất');
  await logout(page);await login(page,'admin');await page.goto('/#/notifications');await expect(page.locator('.notification-row').filter({hasText:'Hoàn tất bảo trì'})).toHaveCount(1);
  await page.screenshot({path:'test-results/notifications-desktop.png',fullPage:true});
  await page.getByRole('button',{name:'Đánh dấu tất cả đã đọc'}).click();await page.reload();await expect(page.getByRole('button',{name:'Đánh dấu tất cả đã đọc'})).toBeDisabled();
  await page.getByRole('button',{name:'Chưa đọc (0)',exact:true}).click();await expect(page.locator('.notification-row')).toHaveCount(0);
  await page.getByRole('button',{name:'Tất cả',exact:true}).click();await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/notifications-mobile.png',fullPage:true});
});
test('không sửa được thì chuyển đơn vị, giữ nhật ký và thông báo kết quả cho giảng viên',async({page})=>{
  await login(page,'giangvien');await page.goto('/#/maintenance');await page.getByRole('button',{name:'Gửi yêu cầu bảo trì',exact:true}).click();await page.getByRole('combobox',{name:'Thiết bị *',exact:true}).selectOption('TB-001');await page.getByLabel('Nội dung / sự cố *').fill('Máy chiếu lỗi nguồn');await page.getByLabel('Ngày đề xuất *').fill('2026-11-15');await page.getByRole('button',{name:'Gửi yêu cầu',exact:true}).click();
  await logout(page);await login(page,'staff');await page.goto('/#/maintenance');await page.getByRole('button',{name:/^Tiếp nhận BT-/}).click();await expect(page.getByRole('combobox',{name:'Hướng xử lý'})).toHaveValue('internal');await page.getByRole('button',{name:'Xác nhận tiếp nhận'}).click();
  const row=page.locator('.maintenance-table tbody tr').filter({hasText:'Máy chiếu lỗi nguồn'});await row.getByRole('button',{name:'Bắt đầu sửa nội bộ',exact:true}).click();await row.getByRole('button',{name:'Chuyển đơn vị sửa chữa',exact:true}).click();
  await page.getByLabel('Lý do chuyển đơn vị *').fill('Đã kiểm tra, hỏng bo nguồn, không có linh kiện');await page.getByRole('combobox',{name:'Đơn vị sửa chữa *',exact:true}).selectOption('NCC-01');await page.getByLabel('Ngày dự kiến nhận lại *').fill('2099-12-31');await page.getByRole('button',{name:'Xác nhận chuyển đơn vị'}).click();
  await expect(row).toContainText('Đang sửa tại đơn vị');await expect(row).toContainText('Thiết bị Minh An');await expect(row.getByRole('button',{name:'Hoàn tất sửa nội bộ',exact:true})).toHaveCount(0);await row.getByRole('button',{name:'Xem hồ sơ'}).click();await expect(page.getByRole('dialog')).toContainText('Bắt đầu sửa nội bộ');await expect(page.getByRole('dialog')).toContainText('hỏng bo nguồn');await page.screenshot({path:'test-results/repair-history-desktop.png',fullPage:true});await page.getByRole('button',{name:'Đóng biểu mẫu'}).click();
  await row.getByRole('button',{name:'Nhận lại & nghiệm thu',exact:true}).click();await page.getByLabel('Kết quả nghiệm thu *').fill('Đơn vị đã thay bo nguồn, kiểm tra đạt');await page.getByRole('button',{name:'Xác nhận nghiệm thu'}).click();
  await logout(page);await login(page,'giangvien');await page.goto('/#/notifications');const completion=page.locator('.notification-row').filter({hasText:'Hoàn tất bảo trì'});await expect(completion).toHaveCount(1);await completion.getByRole('button',{name:'Mở phiếu liên quan'}).click();await expect(page.getByRole('dialog')).toContainText('Đơn vị đã thay bo nguồn');await page.getByRole('button',{name:'Đóng biểu mẫu'}).click();
  await logout(page);await login(page,'ND-04');await page.goto('/#/notifications');await expect(page.locator('.notification-row')).toHaveCount(0);
});
test('quản trị gửi thẳng đơn vị và tự theo dõi giao nhận phiếu ngoài',async({page})=>{
  await login(page,'admin');await create(page,'Gửi đơn vị kiểm tra máy chiếu','external','ND-01');const row=page.locator('.maintenance-table tbody tr').filter({hasText:'Gửi đơn vị kiểm tra máy chiếu'});
  await row.getByRole('button',{name:'Nhận phiếu',exact:true}).click();await row.getByRole('button',{name:'Gửi đơn vị sửa chữa',exact:true}).click();await expect(row).toContainText('Đang sửa tại đơn vị');
  await row.getByRole('button',{name:'Nhận lại & nghiệm thu',exact:true}).click();await page.getByLabel('Kết quả nghiệm thu *').fill('Đơn vị đã sửa xong');await page.getByRole('button',{name:'Xác nhận nghiệm thu'}).click();await expect(row).toContainText('Hoàn tất');
});
test('thông báo giao việc cập nhật ở tab nhân viên mà không cần tải lại',async({page,context})=>{
  await login(page,'admin');const staff=await context.newPage();await login(staff,'staff');
  await create(page,'Công việc gửi sang tab nhân viên');
  await expect(staff.getByRole('link',{name:'Thông báo, 1 chưa đọc',exact:true})).toBeVisible();await staff.goto('/#/notifications');await expect(staff.locator('.notification-row')).toContainText(['Công việc gửi sang tab nhân viên']);
  await staff.getByRole('button',{name:'Đánh dấu tất cả đã đọc'}).click();await staff.reload();await expect(staff.getByRole('link',{name:'Thông báo, 0 chưa đọc',exact:true})).toBeVisible();
  await staff.close();
});
