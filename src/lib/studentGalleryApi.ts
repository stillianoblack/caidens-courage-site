import { campCompatibilityHeaders, hasCampCompatibilitySession } from './campChildSessionApi';
import { familyCompatibilityHeaders, hasFamilyCompatibilitySession } from './familyPortalChildrenApi';
import { browserRuntimeHeaders } from './supabaseRuntimeContext';
import type { StudentGalleryItem } from './studentGalleryService';

function sessionHeaders(): Record<string, string> {
  if (hasFamilyCompatibilitySession()) {
    return { ...familyCompatibilityHeaders(), ...browserRuntimeHeaders() };
  }
  if (hasCampCompatibilitySession()) {
    return { ...campCompatibilityHeaders(), ...browserRuntimeHeaders() };
  }
  return {
    'Content-Type': 'application/json',
    ...browserRuntimeHeaders(),
  };
}

async function galleryRequest(body: Record<string, unknown>) {
  const response = await fetch('/.netlify/functions/portal-student-gallery', {
    method: 'POST',
    credentials: 'include',
    headers: sessionHeaders(),
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.code || 'gallery_denied');
  }
  return payload;
}

export function hasAuthorizedGallerySession(): boolean {
  return hasFamilyCompatibilitySession() || hasCampCompatibilitySession();
}

export async function listCommunityGalleryItems(): Promise<StudentGalleryItem[]> {
  const response = await fetch('/.netlify/functions/portal-student-gallery?action=community', {
    method: 'GET',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...browserRuntimeHeaders(),
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.code || 'gallery_denied');
  }
  return (payload.items || []) as StudentGalleryItem[];
}

export async function shareAuthorizedGalleryItem(id: string): Promise<StudentGalleryItem> {
  const payload = await galleryRequest({ action: 'share', id });
  return payload.item as StudentGalleryItem;
}

export async function listAuthorizedGalleryItems(): Promise<StudentGalleryItem[]> {
  const payload = await galleryRequest({ action: 'list' });
  return (payload.items || []) as StudentGalleryItem[];
}

export async function uploadAuthorizedGalleryItem(input: {
  file: File;
  title: string;
  studentNickname: string;
  groupName?: string;
  caption?: string;
  submitterKey?: string;
}): Promise<StudentGalleryItem> {
  const fileBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('gallery_file_read_failed'));
    reader.readAsDataURL(input.file);
  });
  const payload = await galleryRequest({
    action: 'upload',
    title: input.title,
    studentNickname: input.studentNickname,
    groupName: input.groupName,
    caption: input.caption,
    submitterKey: input.submitterKey,
    contentType: input.file.type,
    fileBase64,
  });
  return payload.item as StudentGalleryItem;
}

export async function reviewAuthorizedGalleryItem(input: {
  id: string;
  status: 'approved' | 'rejected' | 'needs_changes';
  facilitatorNote?: string;
  reviewedBy?: string;
}): Promise<StudentGalleryItem> {
  const payload = await galleryRequest({ action: 'review', ...input });
  return payload.item as StudentGalleryItem;
}
