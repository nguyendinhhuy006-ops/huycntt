import {test,expect} from '@playwright/test';

test('tạo thiết bị ngay trong phòng, chuyển phòng và giữ số lượng sau tải lại',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:/Quản trị viên/}).click();
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.goto('/#/rooms/A.101');
  await page.getByRole('button',{name:'Thêm thiết bị',exact:true}).click();
  await page.getByRole('button',{name:'Tạo thiết bị mới',exact:true}).click();
  await expect(page.getByRole('combobox',{name:'Phòng / vị trí *'})).toHaveValue('A.101');
  await page.getByLabel('Mã tài sản *').fill('TB-ROOM');
  await page.getByLabel('Tên thiết bị *').fill('Thiết bị thêm trong phòng');
  await page.getByLabel('Số lượng',{exact:true}).fill('5');
  await page.getByRole('button',{name:'Lưu thiết bị',exact:true}).click();
  await expect(page.getByRole('link',{name:/Thiết bị thêm trong phòng/})).toBeVisible();
  await page.goto('/#/rooms/KHO');
  await page.getByRole('button',{name:'Thêm thiết bị',exact:true}).click();
  await page.getByLabel('Thiết bị hiện có *').selectOption('TB-ROOM');
  await page.getByRole('button',{name:'Thêm vào phòng',exact:true}).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link',{name:/Thiết bị thêm trong phòng/})).toBeVisible();
  const asset=await page.evaluate(()=>JSON.parse(localStorage.getItem('smart-classroom.react-demo.v1')!).assets.find((a:{id:string})=>a.id==='TB-ROOM'));
  expect(asset.room).toBe('KHO');expect(asset.quantity).toBe(5);
  await page.goto('/#/rooms/A.101');
  await expect(page.getByRole('link',{name:/Thiết bị thêm trong phòng/})).toHaveCount(0);
  await page.evaluate(()=>{
    const key='smart-classroom.react-demo.v1';const db=JSON.parse(localStorage.getItem(key)!);
    db.loans.push({id:'MT-ROOM',borrowerId:'ND-03',borrower:'Giảng viên',purpose:'Kiểm tra thiết bị đang mượn',date:new Date().toISOString(),due:new Date().toISOString(),status:'Đang mượn',items:[{assetId:'TB-ROOM'}]});
    localStorage.setItem(key,JSON.stringify(db));
  });
  await page.reload();
  await page.getByRole('button',{name:'Thêm thiết bị',exact:true}).click();
  await page.getByLabel('Thiết bị hiện có *').selectOption('TB-ROOM');
  await expect(page.getByRole('button',{name:'Thêm vào phòng',exact:true})).toBeDisabled();
  await expect(page.getByText(/Thiết bị đang được mượn, cần nhận trả trước khi chuyển/)).toBeVisible();
  await page.evaluate(()=>{
    const key='smart-classroom.react-demo.v1';const db=JSON.parse(localStorage.getItem(key)!);
    db.rooms.find((r:{id:string})=>r.id==='A.101').roomStatus='Ngừng sử dụng';
    localStorage.setItem(key,JSON.stringify(db));
  });
  await page.reload();
  await expect(page.getByRole('button',{name:'Thêm thiết bị',exact:true})).toBeDisabled();
});
