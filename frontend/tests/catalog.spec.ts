import { test, expect } from '@playwright/test';

test.beforeEach(async ({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:/Quản trị viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
});

test('nhà cung cấp có hồ sơ, thêm/sửa, tìm kiếm, xuất CSV và lưu sau reload',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/#/suppliers');
  await expect(page.getByRole('heading',{name:'Nhà cung cấp',exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Thiết bị Minh An NCC-01'}).click();
  await expect(page.getByRole('heading',{name:'Thiết bị Minh An',exact:true})).toBeVisible();
  await expect(page.locator('.catalog-linked tbody tr')).toHaveCount(5);
  await expect(page.getByText('Nguyễn An',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Danh sách nhà cung cấp'}).click();
  await page.getByRole('button',{name:'Thêm nhà cung cấp',exact:true}).click();
  await page.getByLabel('Mã nhà cung cấp *').fill('NCC-TEST');
  await page.getByLabel('Tên nhà cung cấp *').fill('Đối tác kiểm thử');
  await page.getByLabel('Người liên hệ',{exact:true}).fill('Nguyễn Kiểm Thử');
  await page.getByLabel('Số điện thoại',{exact:true}).fill('0909 123 456');
  await page.getByLabel('Email',{exact:true}).fill('contact@example.com');
  await page.getByLabel('Địa chỉ',{exact:true}).fill('Địa chỉ thử nghiệm');
  await page.getByRole('button',{name:'Lưu nhà cung cấp'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('textbox',{name:'Tìm nhà cung cấp'}).fill('Nguyễn Kiểm Thử');
  await expect(page.locator('.catalog-table tbody tr')).toHaveCount(1);
  const downloadEvent=page.waitForEvent('download');
  await page.getByRole('button',{name:'Xuất CSV',exact:true}).click();
  const download=await downloadEvent;
  expect(download.suggestedFilename()).toBe('nha-cung-cap.csv');
  const stream=await download.createReadStream();let csv='';for await(const chunk of stream!)csv+=chunk.toString();
  expect(csv).toContain('Đối tác kiểm thử');expect(csv).not.toContain('Thiết bị Minh An');
  await page.getByRole('link',{name:'Đối tác kiểm thử NCC-TEST'}).click();
  await page.getByRole('button',{name:'Chỉnh sửa hồ sơ'}).click();
  await page.getByLabel('Người liên hệ',{exact:true}).fill('Người liên hệ mới');
  await page.getByRole('button',{name:'Lưu nhà cung cấp'}).click();
  await page.reload();
  await expect(page.getByText('Người liên hệ mới',{exact:true})).toBeVisible();
  expect(errors).toEqual([]);
  await page.screenshot({path:'test-results/supplier-detail.png',fullPage:true});
});

test('đổi tên loại giữ liên kết, ngừng sử dụng ẩn lựa chọn mới và có thể mở lại',async({page})=>{
  await page.goto('/#/categories/L-1');
  await expect(page.locator('.catalog-linked tbody tr')).toHaveCount(2);
  await page.getByRole('button',{name:'Chỉnh sửa hồ sơ'}).click();
  await page.getByLabel('Tên loại thiết bị *').fill('Máy chiếu giảng đường');
  await page.getByLabel('Đơn vị tính *').fill('Máy');
  await page.getByRole('button',{name:'Lưu loại thiết bị'}).click();
  await expect(page.getByRole('heading',{name:'Máy chiếu giảng đường',exact:true})).toBeVisible();
  await expect(page.locator('.catalog-linked tbody tr')).toHaveCount(2);
  await page.locator('.catalog-asset-link').first().click();
  await expect(page.locator('dd').getByText('Máy chiếu giảng đường',{exact:true})).toBeVisible();
  await page.goto('/#/categories/L-1');
  await page.getByRole('button',{name:'Chỉnh sửa hồ sơ'}).click();
  await page.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('false');
  await page.getByRole('button',{name:'Lưu loại thiết bị'}).click();
  await expect(page.locator('.catalog-profile .badge')).toHaveText('Ngừng sử dụng');
  await page.goto('/#/assets');await page.getByRole('button',{name:'Thêm thiết bị',exact:true}).click();
  await expect(page.getByLabel('Loại thiết bị *').locator('option')).not.toContainText(['Máy chiếu giảng đường']);
  await page.getByRole('button',{name:'Đóng',exact:true}).click();
  await page.goto('/#/categories');
  await page.getByLabel('Trạng thái loại thiết bị').selectOption('inactive');
  await expect(page.locator('.catalog-table tbody tr')).toHaveCount(1);
  await page.getByRole('link',{name:'Máy chiếu giảng đường L-1'}).click();
  await page.getByRole('button',{name:'Chỉnh sửa hồ sơ'}).click();
  await page.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('true');
  await page.getByRole('button',{name:'Lưu loại thiết bị'}).click();
  await expect(page.locator('.catalog-profile .badge')).toHaveText('Đang sử dụng');
});

test('biểu mẫu chặn mã/tên trùng, email sai; hồ sơ cũ giữ nguyên',async({page})=>{
  await page.goto('/#/suppliers');await page.getByRole('button',{name:'Thêm nhà cung cấp',exact:true}).click();
  await page.getByLabel('Mã nhà cung cấp *').fill('NCC-01');
  await page.getByLabel('Tên nhà cung cấp *').fill('Nhà cung cấp mới');
  await page.getByRole('button',{name:'Lưu nhà cung cấp'}).click();
  await expect(page.getByRole('alert')).toContainText('Mã đã tồn tại');
  await page.getByLabel('Mã nhà cung cấp *').fill('NCC-09');
  await page.getByLabel('Email',{exact:true}).fill('sai-email');
  await page.getByRole('button',{name:'Lưu nhà cung cấp'}).click();
  await expect(page.getByRole('alert')).toContainText('Email không hợp lệ');
  await page.getByLabel('Email',{exact:true}).fill('new@example.com');
  await page.getByLabel('Tên nhà cung cấp *').fill('THIẾT BỊ MINH AN');
  await page.getByRole('button',{name:'Lưu nhà cung cấp'}).click();
  await expect(page.getByRole('alert')).toContainText('Tên đã tồn tại');
});

test('danh mục và hồ sơ trên điện thoại không tràn trang, giảng viên không được truy cập',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/#/categories');
  await expect(page.getByRole('heading',{name:'Loại thiết bị',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/categories-mobile.png',fullPage:true});
  await page.goto('/#/suppliers/NCC-01');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Chỉnh sửa hồ sơ'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.getByRole('button',{name:'Đóng biểu mẫu'}).click();
  await page.getByRole('button',{name:'Mở menu'}).click();
  await page.getByRole('button',{name:'Đăng xuất demo'}).click();await page.getByRole('button',{name:/Giảng viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.goto('/#/suppliers/NCC-01');
  await expect(page.getByRole('heading',{name:'Không thể mở trang này'})).toBeVisible();
});

test('chế độ thẻ, sắp xếp và liên hệ từ hồ sơ hoạt động',async({page})=>{
  await page.goto('/#/categories');
  await page.getByRole('button',{name:'Xem dạng thẻ',exact:true}).click();
  await expect(page.locator('.catalog-record-card')).toHaveCount(5);
  await page.getByLabel('Sắp xếp danh mục').selectOption('assets');
  await expect(page.locator('.catalog-record-card').first().locator('.record-asset-summary')).toContainText('3 tài sản');
  await page.screenshot({path:'test-results/categories-cards-desktop.png',fullPage:true});
  await page.goto('/#/suppliers/NCC-01');
  await expect(page.getByRole('link',{name:'Gọi liên hệ',exact:true})).toHaveAttribute('href','tel:0901234567');
  await expect(page.getByRole('link',{name:'Soạn email',exact:true})).toHaveAttribute('href','mailto:minhan@example.com');
  await page.screenshot({path:'test-results/supplier-profile-refined.png',fullPage:true});
});

test('hồ sơ thiếu thông tin có thể lọc và bổ sung, ghi nhận lịch sử thật',async({page})=>{
  await page.goto('/#/suppliers');
  await page.getByRole('button',{name:'Thêm nhà cung cấp',exact:true}).click();
  await page.getByLabel('Mã nhà cung cấp *').fill('NCC-MISSING');
  await page.getByLabel('Tên nhà cung cấp *').fill('Đối tác thiếu liên hệ');
  await page.getByRole('button',{name:'Lưu nhà cung cấp'}).click();
  await page.getByRole('button',{name:'1 hồ sơ cần bổ sung'}).click();
  await expect(page.locator('.catalog-table tbody tr')).toHaveCount(1);
  await page.getByRole('link',{name:'Đối tác thiếu liên hệ NCC-MISSING'}).click();
  await page.getByRole('button',{name:'Bổ sung hồ sơ'}).click();
  await page.getByLabel('Người liên hệ',{exact:true}).fill('Mai');
  await page.getByLabel('Email',{exact:true}).fill('mai@example.com');
  await page.getByLabel('Địa chỉ',{exact:true}).fill('Địa chỉ thử nghiệm');
  await page.getByRole('button',{name:'Lưu nhà cung cấp'}).click();
  await expect(page.locator('.catalog-quality-note')).toHaveCount(0);
  await expect(page.locator('.catalog-audit-row')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.catalog-audit-row')).toHaveCount(2);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/#/suppliers');
  await page.getByRole('textbox',{name:'Tìm nhà cung cấp'}).fill('doi tac');
  await expect(page.locator('.catalog-table tbody tr')).toHaveCount(1);
  await expect(page.getByRole('link',{name:'Chi tiết'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/suppliers-mobile-refined.png',fullPage:true});
});
