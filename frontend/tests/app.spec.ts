import { test, expect } from '@playwright/test';

test('quản lý tài sản, tạo phiếu, bàn giao và trả; dữ liệu tồn tại sau reload', async ({ page }) => {
  const errors: string[]=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:/Quản trị viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Một ngày vận hành hiệu quả'})).toBeVisible();
  await page.screenshot({path:'test-results/dashboard.png',fullPage:true});
  await page.getByRole('button',{name:'Thêm thiết bị'}).click();
  await page.getByLabel('Mã tài sản *').fill('TB-TEST');
  await page.getByLabel('Tên thiết bị *').fill('Máy chiếu kiểm thử');
  await page.getByLabel('Serial',{exact:true}).fill('TEST-123');
  await page.getByRole('button',{name:'Lưu thiết bị'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/#/assets/TB-TEST');
  await expect(page.getByRole('heading',{name:'Máy chiếu kiểm thử',exact:true}).first()).toBeVisible();
  await page.getByRole('button',{name:'Lập yêu cầu mượn'}).click();
  await page.getByLabel('Mục đích sử dụng *').fill('Kiểm thử vòng mượn trả');
  await page.getByRole('button',{name:'Gửi yêu cầu'}).click();
  await expect(page.getByRole('button',{name:'Duyệt yêu cầu'})).toBeVisible();
  await page.getByRole('button',{name:'Duyệt yêu cầu'}).click();
  await page.getByRole('button',{name:'Xác nhận bàn giao'}).click();
  await page.getByRole('button',{name:'Ghi nhận trả',exact:true}).click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await page.getByRole('dialog').getByRole('combobox').selectOption('Hỏng');
  await page.getByRole('button',{name:'Xác nhận trả 1 thiết bị'}).click();
  await expect(page.locator('.loan-detail-top').getByText('Hoàn tất')).toBeVisible();
  await page.reload();
  await expect(page.locator('.loan-detail-top').getByText('Hoàn tất')).toBeVisible();
  await page.goto('/#/assets/TB-TEST');
  await expect(page.getByText('Hỏng',{exact:true}).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('AI mở đúng kết quả, giảng viên chỉ thấy phiếu của mình, bộ lọc hoạt động', async ({ page }) => {
  await page.goto('/');await page.getByRole('button',{name:/Giảng viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.goto('/#/assistant');
  await page.getByRole('button',{name:'Tìm máy chiếu đang sẵn sàng'}).click();
  await expect(page.locator('.ai-asset')).toHaveCount(2);
  await page.locator('.ai-asset').first().click();
  await expect(page.getByRole('heading',{name:'Máy chiếu Epson EB-X51',exact:true}).first()).toBeVisible();
  await page.goto('/#/loans');
  await expect(page.getByRole('link',{name:'PM-0261',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'PM-0260',exact:true})).toHaveCount(0);
  await page.goto('/#/people');
  await expect(page.getByRole('heading',{name:'Không thể mở trang này'})).toBeVisible();
  await page.goto('/#/assets?room=A.101');
  await expect(page.getByLabel('Phòng học',{exact:true})).toHaveValue('A.101');
  await expect(page.locator('tbody tr')).toHaveCount(2);
});

test('mobile không tràn ngang và menu hoạt động', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');await page.getByRole('button',{name:/Quản trị viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Một ngày vận hành hiệu quả'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/mobile.png',fullPage:true});
  await page.getByRole('button',{name:'Mở menu'}).click();
  await page.getByRole('navigation').getByRole('link',{name:'Trợ lý AI'}).click();
  await expect(page.getByRole('heading',{name:'Trợ lý quản lý thông minh'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/assistant-mobile.png',fullPage:true});
});
