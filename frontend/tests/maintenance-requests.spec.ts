import {test,expect,type Page} from '@playwright/test';
async function login(page:Page,user:string){await page.getByLabel('Tài khoản',{exact:true}).fill(user);await page.getByLabel('Mật khẩu',{exact:true}).fill('Demo@123');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();}
test('giảng viên gửi phiếu riêng, nhân viên tiếp nhận xử lý và trả kết quả',async({page})=>{
  await page.goto('/#/login');await login(page,'giangvien');await page.goto('/#/assets/TB-001');
  await page.getByRole('button',{name:'Gửi yêu cầu bảo trì',exact:true}).click();
  await expect(page.getByRole('combobox',{name:'Thiết bị *',exact:true})).toHaveValue('TB-001');
  await page.getByLabel('Nội dung / sự cố *').fill('Máy chiếu nhấp nháy khi giảng bài');await page.getByLabel('Ngày đề xuất *').fill('2026-11-16');await page.getByLabel('Mô tả chi tiết').fill('Kiểm tra cổng HDMI và bóng đèn');
  await expect(page.getByRole('combobox',{name:'Nhân viên theo dõi *',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Gửi yêu cầu',exact:true}).click();await expect(page.locator('tbody tr')).toContainText(['Chờ tiếp nhận']);await expect(page.getByRole('button',{name:'Gửi đơn vị sửa chữa',exact:true})).toHaveCount(0);
  await page.reload();await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button',{name:'Đăng xuất demo'}).click();await login(page,'ND-04');await page.goto('/#/maintenance');await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.getByRole('button',{name:'Đăng xuất demo'}).click();await login(page,'staff');await page.goto('/#/maintenance');
  await page.getByRole('button',{name:/^Tiếp nhận BT-/}).click();await page.getByRole('combobox',{name:'Hướng xử lý'}).selectOption('external');await page.getByLabel('Ngày dự kiến nhận lại *').fill('2099-12-31');await expect(page.getByRole('combobox',{name:'Nhân viên theo dõi *',exact:true})).toHaveCount(0);await page.getByRole('combobox',{name:'Đơn vị sửa chữa *',exact:true}).selectOption('NCC-01');await page.getByRole('button',{name:'Xác nhận tiếp nhận'}).click();
  const row=page.locator('.maintenance-table tbody tr').filter({hasText:'Máy chiếu nhấp nháy khi giảng bài'});await expect(row).toContainText('Đã nhận phiếu');await row.getByRole('button',{name:'Gửi đơn vị sửa chữa',exact:true}).click();await row.getByRole('button',{name:'Nhận lại & nghiệm thu',exact:true}).click();
  await page.getByLabel('Kết quả nghiệm thu *').fill('Đã thay cáp HDMI, thử hoạt động tốt');await page.getByRole('button',{name:'Xác nhận nghiệm thu'}).click();
  await page.getByRole('button',{name:'Đăng xuất demo'}).click();await login(page,'giangvien');await page.goto('/#/maintenance');await expect(page.locator('tbody tr')).toContainText(['Hoàn tất']);await page.getByRole('button',{name:'Xem yêu cầu'}).click();await expect(page.getByRole('dialog')).toContainText('Đã thay cáp HDMI, thử hoạt động tốt');await page.getByRole('button',{name:'Đóng biểu mẫu'}).click();
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/lecturer-maintenance-mobile.png',fullPage:true});
});
