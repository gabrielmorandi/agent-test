import { Agent, callable } from 'agents';
import { createWorkersAI } from 'workers-ai-provider';
import { generateText } from 'ai';

export class CodeAgent extends Agent<Env> {
    async onRequest(_request: Request): Promise<Response> {
        return new Response('Not found', { status: 404 });
    }

    private model() {
        return createWorkersAI({ binding: this.env.AI })(
            '@cf/zai-org/glm-4.7-flash'
        );
    }

    @callable()
    async generateCode(prompt: string, language: string): Promise<string> {
        const { text } = await generateText({
            model: this.model(),
            system: `You are an expert ${language} developer. Generate clean, production-quality code. Return only the code block, no prose unless the user explicitly asks for explanation.`,
            prompt
        });
        return text;
    }

    @callable()
    async debugCode(
        code: string,
        error: string,
        language: string
    ): Promise<string> {
        const { text } = await generateText({
            model: this.model(),
            system: `You are an expert ${language} debugger. Identify the root cause of the error and provide a corrected version of the code with a brief explanation of what was wrong.`,
            prompt: `Code:\n\`\`\`${language}\n${code}\n\`\`\`\n\nError:\n${error}`
        });
        return text;
    }

    @callable()
    async reviewCode(code: string): Promise<string> {
        const { text } = await generateText({
            model: this.model(),
            system: `You are a senior code reviewer. Identify bugs, security issues, performance problems, and style improvements. Be concise and actionable.`,
            prompt: `Review this code:\n\`\`\`\n${code}\n\`\`\``
        });
        return text;
    }

    @callable()
    async explainCode(code: string): Promise<string> {
        const { text } = await generateText({
            model: this.model(),
            system: `You are a patient programming teacher. Explain what the code does in clear, plain language. Break it down step by step.`,
            prompt: `Explain this code:\n\`\`\`\n${code}\n\`\`\``
        });
        return text;
    }
}
