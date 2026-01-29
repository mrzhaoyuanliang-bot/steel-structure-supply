// src/lib/sms.ts
import axios from "axios";

export async function sendSMS(phone: string, code: string) {
  console.log(`📱 模拟发送验证码: ${code} 到 ${phone}`);

  // 实际使用短信服务时替换这里的逻辑：
  // await axios.post("SMS_API_ENDPOINT", {
  //   PhoneNumbers: phone,
  //   TemplateCode: "SMS_1234567",
  //   SignName: "钢信通",
  //   TemplateParam: JSON.stringify({ code }),
  // });

  return true;
}
