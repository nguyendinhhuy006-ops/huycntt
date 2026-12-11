import { test, expect } from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/');await page.getByRole('button',{name:/Quản trị viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();});

test('phòng học thêm/sửa, mở hồ sơ và liên kết tài sản',async({page})=>{
  await page.goto('/#/rooms');
  await page.getByRole('button',{name:'Thêm phòng học',exact:true}).click();
  await page.getByLabel('Mã phòng *').fill('P-TEST');await page.getByLabel('Tên phòng *').fill('Phòng thử nghiệm');
  await page.getByLabel('Tòa nhà',{exact:true}).fill('Tòa C');await page.getByLabel('Tầng',{exact:true}).fill('3');await page.getByLabel('Sức chứa (chỗ ngồi)').fill('45');
  await page.getByRole('button',{name:'Lưu hồ sơ'}).click();
  await page.getByRole('link',{name:'Phòng thử nghiệm',exact:true}).click();
  await expect(page.getByText('45 chỗ',{exact:true})).toBeVisible();
  await page.goto('/#/assets/TB-001');await page.getByRole('button',{name:'Chỉnh sửa thông tin'}).click();
  await page.getByRole('combobox',{name:'Phòng / vị trí *'}).selectOption('P-TEST');await page.getByRole('button',{name:'Lưu thiết bị'}).click();
  await page.goto('/#/rooms/P-TEST');
  await expect(page.getByRole('link',{name:/Máy chiếu Epson EB-X51/})).toBeVisible();
  await page.reload();await expect(page.getByText('45 chỗ',{exact:true})).toBeVisible();
});

test('nhân sự tạo hồ sơ, khóa và bảo vệ tài khoản quản trị đang dùng',async({page})=>{
  await page.goto('/#/people');await page.getByRole('button',{name:'Thêm nhân sự',exact:true}).click();
  await page.getByLabel('Mã hồ sơ *').fill('ND-TEST');await page.getByLabel('Họ và tên *').fill('Nhân sự kiểm thử');await page.getByLabel('Đơn vị công tác *').fill('Phòng đào tạo');await page.getByLabel('Email',{exact:true}).fill('nhansu@example.com');
  await page.getByRole('button',{name:'Lưu hồ sơ'}).click();
  await page.goto('/#/people/ND-TEST');await expect(page.getByText('nhansu@example.com',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Chỉnh sửa hồ sơ'}).click();await page.getByRole('combobox',{name:'Trạng thái hồ sơ'}).selectOption('false');await page.getByRole('button',{name:'Lưu hồ sơ'}).click();
  await expect(page.locator('dd').getByText('Đã khóa',{exact:true})).toBeVisible();
  await page.goto('/#/loans/new');await expect(page.getByRole('combobox',{name:'Người mượn *'}).locator('option')).not.toContainText(['Nhân sự kiểm thử']);
  await page.goto('/#/people/ND-01');await page.getByRole('button',{name:'Chỉnh sửa hồ sơ'}).click();await page.getByRole('combobox',{name:'Trạng thái hồ sơ'}).selectOption('false');await page.getByRole('button',{name:'Lưu hồ sơ'}).click();
  await expect(page.getByRole('alert')).toContainText('tài khoản đang sử dụng');
});

test('báo cáo lọc ngày, mốc thực tế, xuất đúng dữ liệu và chặn khoảng ngày sai',async({page})=>{
  await page.goto('/#/reports');await page.getByRole('button',{name:'Hoạt động mượn / trả',exact:true}).click();
  await page.getByLabel('Từ ngày',{exact:true}).fill('2026-11-08');await page.getByLabel('Đến ngày',{exact:true}).fill('2026-11-10');
  await expect(page.locator('.report-data tbody tr')).toHaveCount(2);
  await page.getByRole('combobox',{name:'Mốc thống kê'}).selectOption('returned');await expect(page.locator('.report-data tbody tr')).toHaveCount(0);
  await page.getByLabel('Từ ngày',{exact:true}).fill('2026-11-07');await expect(page.locator('.report-data tbody tr')).toHaveCount(1);
  const event=page.waitForEvent('download');await page.getByRole('button',{name:'Xuất CSV theo bộ lọc'}).click();const download=await event;const stream=await download.createReadStream();let csv='';for await(const chunk of stream!)csv+=chunk.toString();expect(csv).toContain('PM-0258');expect(csv).not.toContain('PM-0260');
  await page.getByLabel('Từ ngày',{exact:true}).fill('2026-11-12');await expect(page.getByRole('alert')).toContainText('Ngày bắt đầu');await expect(page.getByRole('button',{name:'Xuất CSV theo bộ lọc'})).toBeDisabled();
});

test('trợ lý lưu hội thoại theo tài khoản và chuyển đủ tài sản gợi ý sang nháp',async({page})=>{
  await page.goto('/#/assistant');await page.getByRole('button',{name:'Gợi ý thiết bị cho buổi giảng'}).click();await expect(page.locator('.ai-asset')).toHaveCount(3);
  await page.getByRole('button',{name:'Mở biểu mẫu mượn'}).click();await expect(page.getByRole('checkbox',{checked:true})).toHaveCount(3);
  await page.goto('/#/assistant');await expect(page.locator('.message.user')).toHaveCount(1);await page.reload();await expect(page.locator('.message.user')).toHaveCount(1);
  await page.getByRole('button',{name:'Đăng xuất demo'}).click();await page.getByRole('button',{name:/Giảng viên/}).click();await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.goto('/#/assistant');await expect(page.locator('.message.user')).toHaveCount(0);
  await page.goto('/#/assets/TB-002');await expect(page.getByText('Lê Hoàng Nam',{exact:false})).toHaveCount(0);
});

test('tất cả menu hoạt động ở desktop và điện thoại, không lỗi JS hoặc tràn ngang',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  for(const size of [{width:1440,height:960},{width:390,height:844}]){
    await page.setViewportSize(size);
    for(const route of ['dashboard','assets','loans','rooms','categories','suppliers','maintenance','notifications','permissions','reports','people','assistant']){
      await page.goto('/#/'+route);await expect(page.locator('h1')).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' không tràn ngang').toBe(true);
      if(['dashboard','rooms','reports','people','assistant'].includes(route))await page.screenshot({path:`test-results/all-${route}-${size.width}.png`,fullPage:true});
    }
  }
  expect(errors).toEqual([]);
});
