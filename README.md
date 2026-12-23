# Sổ điểm của tôi

Web cá nhân lưu điểm theo học kỳ, thử điểm dự đoán và dự báo GPA cuối khóa. Next.js, Tailwind, Recharts, Supabase.

Chưa gắn Supabase thì dữ liệu nằm trên trình duyệt. Có đủ hai biến trong `.env.example` thì web bật đăng nhập và lưu lên Supabase.

## Deploy lên Vercel (làm bằng Safari)

1. Vào https://vercel.com, đăng nhập bằng GitHub.
2. **Add New → Project**, chọn repo `webgpa`, bấm **Import**. Không thấy repo thì cấp quyền cho Vercel đọc repo này.
3. Giữ nguyên mọi cài đặt, bấm **Deploy**.

## Gắn Supabase

1. Trong dự án trên Vercel: **Storage → Create Database → Supabase**, tạo xong thì **Connect** với dự án này, chọn cả môi trường Production.
2. Mở Supabase từ trang đó. Vào **SQL Editor**, dán toàn bộ `supabase/schema.sql`, bấm **Run**.
3. **Authentication → Users → Add user → Create new user**: nhập email, mật khẩu mạnh, bật **Auto Confirm User**.
4. **Authentication → Sign In / Providers**: tắt **Allow new users to sign up**, lưu lại.
5. Về Vercel: **Deployments**, mở menu `…` của bản mới nhất, chọn **Redeploy**.
6. Mở lại đúng địa chỉ web cũ, đăng nhập, bấm **Chuyển lên tài khoản** nếu đã nhập điểm trước đó.

## Nhập danh sách môn

**Bảng điểm → Nhập danh sách**, dán bảng hoặc chọn file CSV. Các cột cách nhau bằng dấu chấm phẩy hoặc tab:

```
Kỳ;Mã môn;Tên môn;TC;CC;KT1;KT2;CK;Không tính GPA
Kỳ 1, 2025–2026;MON01;Tên môn thứ nhất;3;10;8;8;8,5;
Kỳ 2, 2025–2026;MON02;Tên môn chưa học;3;;;;;
Kỳ 2, 2025–2026;MON03;Giáo dục thể chất;1;;;;;x
```

- Chỉ bắt buộc tên môn và số tín chỉ. Điểm chưa có thì để trống, vắng không lý do ghi `V`.
- Kỳ hè ghi `Kỳ hè, 2025–2026`.
- Nhập lại môn đã có trong cùng kỳ: cập nhật, ô trống không xóa điểm cũ.
- Môn chưa đủ điểm mà danh sách mới ghi kỳ khác: chuyển sang kỳ mới.
- Môn đã có điểm mà xuất hiện ở kỳ khác: thêm một lần học lại hoặc cải thiện.

## Phát triển

`npm install`, `npm run dev`, `npm test`, `npm run build`. Công thức nằm ở `lib/grade.ts` và `lib/gpa.ts`, giá trị mặc định ở `lib/config.ts`.
