import { Request, Response } from 'express';
import Thumbnail from '../models/Thumbnail.js';
import { v2 as cloudinary } from 'cloudinary';
import Replicate from 'replicate';

const stylePrompts = {
    'Bold & Graphic': 'eye-catching thumbnail, bold typography, vibrant colors, expressive facial reaction, dramatic lighting, high contrast, click-worthy composition, professional style',
    'Tech/Futuristic': 'futuristic thumbnail, sleek modern design, digital UI elements, glowing accents, holographic effects, cyber-tech aesthetic, sharp lighting, high-tech atmosphere',
    'Minimalist': 'minimalist thumbnail, clean layout, simple shapes, limited color palette, plenty of negative space, modern flat design, clear focal point',
    'Photorealistic': 'photorealistic thumbnail, ultra-realistic lighting, natural skin tones, candid moment, DSLR-style photography, lifestyle realism, shallow depth of field',
    'Illustrated': 'illustrated thumbnail, custom digital illustration, stylized characters, bold outlines, vibrant colors, creative cartoon or vector art style',
};

const colorSchemeDescriptions = {
    vibrant: 'vibrant and energetic colors, high saturation, bold contrasts, eye-catching palette',
    sunset: 'warm sunset tones, orange pink and purple hues, soft gradients, cinematic glow',
    forest: 'natural green tones, earthy colors, calm and organic palette, fresh atmosphere',
    neon: 'neon glow effects, electric blues and pinks, cyberpunk lighting, high contrast glow',
    purple: 'purple-dominant color palette, magenta and violet tones, modern and stylish mood',
    monochrome: 'black and white color scheme, high contrast, dramatic lighting, timeless aesthetic',
    ocean: 'cool blue and teal tones, aquatic color palette, fresh and clean atmosphere',
    pastel: 'soft pastel colors, low saturation, gentle tones, calm and friendly aesthetic',
};

export const generateThumbnail = async (req: Request, res: Response) => {
    let thumbnail: any = null;
    
    try {
        const { userId } = req.session;
        const { title, prompt: user_prompt, style, aspect_ratio, color_scheme, text_overlay } = req.body;

        thumbnail = await Thumbnail.create({
            userId,
            title,
            prompt_used: user_prompt,
            user_prompt,
            style,
            aspect_ratio,
            color_scheme,
            text_overlay,
            isGenerating: true,
        });

        // Use correct model name - changing from gemini-3-pro-image-preview to gemini-2.0-flash
        const model = 'gemini-2.0-flash';

        let prompt = `Create a ${stylePrompts[style as keyof typeof stylePrompts]} for: "${title}"`;

        if (color_scheme) {
            prompt += ` Use a ${colorSchemeDescriptions[color_scheme as keyof typeof colorSchemeDescriptions]} color scheme.`;
        }

        if (user_prompt) {
            prompt += ` Additional details: ${user_prompt}.`;
        }

        prompt += ` The thumbnail should be ${aspect_ratio}, visually stunning, and designed to maximize click-through rate. Make it bold, professional, and impossible to ignore.`;

        console.log('🎨 Generating thumbnail with prompt:', prompt);

        // Generate the image using the Replicate API model
        try {
            const client = new Replicate({
                auth: process.env.REPLICATE_API_TOKEN as string
            });

            console.log('🎨 Generating thumbnail on Replicate...');

            const output: any = await client.run(
                "stable-diffusion-3-5-large",
                {
                    prompt: prompt,
                    aspect_ratio: aspect_ratio || "16:9",
                    num_outputs: 1,
                }
            );

            console.log('✅ Received image from Replicate');

            if (!output || !output[0]) {
                throw new Error('Failed to generate image from Replicate');
            }

            const imageUrl = output[0];
            console.log('📤 Uploading to Cloudinary...');

            // Download the image from Replicate URL and upload to Cloudinary
            const uploadResult = await cloudinary.uploader.upload(imageUrl, {
                resource_type: 'image',
                folder: 'thumblify',
            });

            console.log('✅ Image uploaded to Cloudinary:', uploadResult.secure_url);

            thumbnail.image_url = uploadResult.secure_url;
            thumbnail.isGenerating = false;
            await thumbnail.save();

            res.json({ message: 'Thumbnail Generated', thumbnail });
        } catch (aiError: any) {
            console.error('❌ Image Generation Error:', {
                status: aiError.status,
                code: aiError.code,
                message: aiError.message,
            });

            // Handle quota errors
            if (aiError.status === 'RESOURCE_EXHAUSTED' || aiError.code === 429) {
                thumbnail.isGenerating = false;
                await thumbnail.save();
                return res.status(429).json({ 
                    message: 'API quota exceeded. Please try again later.',
                    error: 'QUOTA_EXCEEDED',
                    retryAfter: 3600
                });
            }
            throw aiError;
        }
    } catch (error: any) {
        console.error('❌ Error generating thumbnail:', error.message);
        
        // Update thumbnail status if it was created
        if (thumbnail?._id) {
            await Thumbnail.findByIdAndUpdate(thumbnail._id, { isGenerating: false }).catch(() => {});
        }
        
        res.status(500).json({ 
            message: error.message || 'Failed to generate thumbnail',
            details: process.env.NODE_ENV === 'development' ? error.toString() : undefined
        });
    }
};

// Controllers For Thumbnail Deletion
export const deleteThumbnail = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { userId } = req.session;

        await Thumbnail.findByIdAndDelete({ _id: id, userId });

        res.json({ message: 'Thumbnail deleted successfully' });
    } catch (error: any) {
        console.log(error);
        res.status(500).json({ message: error.message });
    }
};
