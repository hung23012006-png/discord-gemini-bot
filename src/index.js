import { InteractionType, InteractionResponseType, verifyKey } from 'discord-interactions';

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    // 1. Xác thực chữ ký bảo mật từ Discord
    const signature = request.headers.get('x-signature-ed25519');
    const timestamp = request.headers.get('x-signature-timestamp');
    const body = await request.text();

    const isValidRequest =
      signature &&
      timestamp &&
      (await verifyKey(body, signature, timestamp, env.DISCORD_PUBLIC_KEY));

    if (!isValidRequest) {
      return new Response('Bad request signature', { status: 401 });
    }

    const interaction = JSON.parse(body);

    // 2. Phản hồi PING khi Discord kiểm tra Endpoint
    if (interaction.type === InteractionType.PING) {
      return Response.json({ type: InteractionResponseType.PONG });
    }

    // 3. Xử lý lệnh /chat
    if (interaction.type === InteractionType.APPLICATION_COMMAND) {
      if (interaction.data.name === 'chat') {
        const prompt = interaction.data.options?.[0]?.value || '';

        ctx.waitUntil(handleGeminiResponse(interaction, prompt, env.GEMINI_API_KEY));

        return Response.json({
          type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
        });
      }
    }

    return new Response('Unknown command', { status: 400 });
  },
};

async function handleGeminiResponse(interaction, prompt, apiKey) {
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  let replyText = '';

  try {
    const res = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      replyText = `Lỗi từ Gemini API (${res.status}): ${data.error?.message || 'Không rõ nguyên nhân'}`;
    } else {
      replyText = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Gemini không trả về nội dung.';
    }
  } catch (err) {
    replyText = `Lỗi kết nối: ${err.message}`;
  }

  // Cắt bớt nếu vượt quá giới hạn 2000 ký tự của Discord
  if (replyText.length > 1950) {
    replyText = replyText.slice(0, 1950) + '\n...(đã cắt bớt do quá 2000 ký tự)';
  }

  const webhookUrl = `https://discord.com/api/v10/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`;

  await fetch(webhookUrl, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: `**Câu hỏi:** ${prompt}\n\n${replyText}`,
    }),
  });
}