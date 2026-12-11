import {test,expect} from '@playwright/test';
test('đăng nhập sai/đúng, lưu phiên, đăng xuất và quyền theo actor',async({page})=>{
  await page.goto('/#/maintenance');await expect(page.getByRole('heading',{name:'Đăng nhập hệ thống'})).toBeVisible();
  await page.getByLabel('Tài khoản',{exact:true}).fill('staff');await page.getByLabel('Mật khẩu',{exact:true}).fill('sai');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await expect(page.getByRole('alert')).toContainText('không đúng');
  await page.getByLabel('Mật khẩu',{exact:true}).fill('Demo@123');await page.getByRole('button',{name:'Hiện mật khẩu'}).click();await expect(page.getByLabel('Mật khẩu',{exact:true})).toHaveAttribute('type','text');
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await expect(page.getByRole('heading',{name:'Bảo trì thiết bị',exact:true})).toBeVisible();
  await expect(page.getByLabel('Đổi vai trò demo')).toHaveCount(0);await page.reload();await expect(page.getByRole('heading',{name:'Bảo trì thiết bị',exact:true})).toBeVisible();
  await page.goto('/#/people');await expect(page.getByRole('heading',{name:'Không thể mở trang này'})).toBeVisible();
  await page.getByRole('button',{name:'Đăng xuất demo'}).click();await page.goto('/#/assets');await expect(page.getByRole('heading',{name:'Đăng nhập hệ thống'})).toBeVisible();
  await page.getByRole('button',{name:/Giảng viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.goto('/#/reports');await expect(page.getByRole('heading',{name:'Không thể mở trang này'})).toBeVisible();
});
test('đăng nhập trên điện thoại và phiên cũ không cấp quyền',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');await page.evaluate(()=>sessionStorage.setItem('smart-demo-role','admin'));await page.reload();
  await expect(page.getByRole('heading',{name:'Đăng nhập hệ thống'})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/login-mobile.png',fullPage:true});await page.setViewportSize({width:1440,height:960});await page.screenshot({path:'test-results/login-desktop.png',fullPage:true});
});
test('quản trị xem ma trận và quản lý vai trò, phiên hết hạn quay về đăng nhập',async({page})=>{
  await page.goto('/#/login');await page.getByRole('button',{name:/Quản trị viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.goto('/#/permissions');await expect(page.getByRole('heading',{name:'Phân quyền actor',exact:true})).toBeVisible();await expect(page.locator('tbody tr')).toHaveCount(12);
  await page.getByRole('link',{name:'Quản lý vai trò nhân sự'}).click();await expect(page.getByRole('heading',{name:'Nhân sự & tài khoản',exact:true})).toBeVisible();
  await page.evaluate(()=>sessionStorage.setItem('smart-classroom.auth.v1',JSON.stringify({personId:'ND-01',expiresAt:Date.now()-1})));await page.reload();await expect(page.getByRole('heading',{name:'Đăng nhập hệ thống'})).toBeVisible();
});
