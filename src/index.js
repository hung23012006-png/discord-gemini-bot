import { InteractionType, InteractionResponseType, verifyKey } from 'discord-interactions';

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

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

    if (interaction.type === InteractionType.PING) {
      return Response.json({ type: InteractionResponseType.PONG });
    }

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
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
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
      console.error('Gemini API error:', res.status, JSON.stringify(data));
      replyText = `Lỗi từ Gemini API (${res.status}): ${data.error?.message || 'Không rõ nguyên nhân'}`;
    } else {
      replyText = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Gemini không trả về nội dung.';
    }
  } catch (err) {
    console.error('Fetch Gemini failed:', err);
    replyText = `Lỗi kết nối Gemini: ${err.message}`;
  }

  // Giới hạn tổng toàn bộ tin nhắn dưới 2000 ký tự (tính cả phần tiêu đề câu hỏi)
  const header = `**Câu hỏi:** ${prompt.slice(0, 200)}\n\n`;
  const maxReplyLen = 1950 - header.length;
  if (replyText.length > maxReplyLen) {
    replyText = replyText.slice(0, maxReplyLen) + '\n...(đã cắt bớt do quá 2000 ký tự)';
  }

  const webhookUrl = `https://discord.com/api/v10/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`;

  const discordRes = await fetch(webhookUrl, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (https://github.com/hung23012006-png/discord-gemini-bot, 1.0)',
    },
    body: JSON.stringify({
      content: header + replyText,
    }),
  });

  if (!discordRes.ok) {
    console.error('Discord Webhook PATCH error:', discordRes.status, await discordRes.text());
  }
}