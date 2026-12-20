type TranscriptionResponse = {
  text?: string;
  error?: string;
};

// Helper to convert File to base64 for the transcription endpoint
const fileToBase64Payload = async (file: File) => {
  const base64EncodedDataPromise = new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(file);
  });

  return {
    data: await base64EncodedDataPromise,
    mimeType: file.type || 'audio/mpeg',
  };
};

export const transcribeAudio = async (audioFile: File): Promise<string> => {
  const audioPayload = await fileToBase64Payload(audioFile);

  try {
    const response = await fetch('/api/transcribe-audio', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(audioPayload),
    });

    const data = (await response.json().catch(() => ({}))) as TranscriptionResponse;

    if (!response.ok) {
      throw new Error(data.error || `Transcription failed with status ${response.status}`);
    }

    if (data.error) {
      console.error('Error transcribing audio with Gemini:', data.error);
      return `[00:00.00]Transcription failed: ${data.error}`;
    }

    const lrcContent = data.text?.trim() ?? '';

    if (lrcContent.startsWith('[') && lrcContent.includes(']')) {
      return lrcContent;
    }

    console.warn('Gemini response was not in expected LRC format:', lrcContent);
    throw new Error('Invalid format');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'API error';

    if (message === 'Invalid format') {
      return `[00:00.00]Transcription failed: Invalid format.`;
    }

    console.error('Error transcribing audio with Gemini:', error);
    return `[00:00.00]Transcription failed: API error.`;
  }
};
