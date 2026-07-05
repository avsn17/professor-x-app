import { streamText } from 'ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

const PROMPT_INSTRUCTIONS = [
  'The first document is a grading handbook/rubric. The second document is a student term paper.',
  'Grade the paper strictly according to the rubric in the handbook.',
  'Respond with ONLY a raw JSON object, no markdown fences, no preamble, matching exactly this shape:',
  '{"overall_score": <integer 0-100>, "letter_grade": "<e.g. B+>", "summary": "<2-3 sentence overview>", "strengths": ["...", "..."], "improvements": ["...", "..."]}',
].join(' ');

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const handbook = formData.get('handbook') as File | null;
    const paper = formData.get('paper') as File | null;

    if (!handbook || !paper) {
      return new Response('Missing handbook or paper file.', { status: 400 });
    }

    const handbookBuffer = Buffer.from(await handbook.arrayBuffer());
    const paperBuffer = Buffer.from(await paper.arrayBuffer());

    const result = streamText({
      model: 'anthropic/claude-opus-4.8',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'file', data: handbookBuffer, mediaType: 'application/pdf' },
            { type: 'file', data: paperBuffer, mediaType: 'application/pdf' },
            { type: 'text', text: PROMPT_INSTRUCTIONS },
          ],
        },
      ],
    });

    return result.toTextStreamResponse();
  } catch (err: any) {
    return new Response(`Grading failed: ${err?.message || 'unknown error'}`, { status: 500 });
  }
}
