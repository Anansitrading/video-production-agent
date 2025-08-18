import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://deuqjwneopetvlucvwzo.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRldXFqd25lb3BldHZsdWN2d3pvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ5MzQ4ODEsImV4cCI6MjA3MDUxMDg4MX0.XoY48WtuhK0mrqU-6sXKsz9szyYpVC8CWVLEkWQbNMk'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Types for our database schema
export interface VideoProject {
  id: string
  user_id?: string
  title: string
  creative_brief?: string
  status: string
  total_duration: number
  scene_count: number
  final_video_url?: string
  thumbnail_url?: string
  created_at: string
  updated_at: string
}

export interface StoryboardFrame {
  id: string
  project_id: string
  frame_number: number
  scene_description: string
  image_prompt: string
  image_url: string
  image_seed: string
  duration: number
  created_at: string
  updated_at: string
}

export interface VideoClip {
  id: string
  frame_id: string
  clip_type: 'draft' | 'final'
  video_url: string
  duration: number
  generation_seed: string
  status: string
  created_at: string
  updated_at: string
}

export interface Playbook {
  id: string
  project_id: string
  playbook_yaml: string
  tools_used: Record<string, any>
  generation_params: Record<string, any>
  is_published: boolean
  published_at?: string
  created_at: string
}

export interface ChatSession {
  id: string
  user_id?: string
  project_id: string
  session_data: Record<string, any>
  last_active: string
  created_at: string
}

export interface PlanTemplate {
  id: string;
  user_id: string;
  template_name: string;
  plan_data: Record<string, any>;
  created_at: string;
}

// Helpers
// Safely serialize arbitrary data to plain JSON-compatible objects.
// - Converts Date to ISO string
// - Drops functions/symbols/undefined
// - Handles circular references by replacing with "[Circular]"
function toSafeJson<T = any>(value: T): T {
  const seen = new WeakSet()
  const json = JSON.stringify(
    value,
    (_key, val) => {
      if (val instanceof Date) return val.toISOString()
      if (typeof val === 'function' || typeof val === 'symbol') return undefined
      if (val === undefined) return undefined
      if (val && typeof val === 'object') {
        if (seen.has(val)) return '[Circular]'
        seen.add(val)
      }
      return val
    }
  )
  return json ? JSON.parse(json) : (json as unknown as T)
}

function preview(obj: any, max = 500): string {
  try {
    const str = JSON.stringify(obj)
    return str.length > max ? str.slice(0, max) + `… (+${str.length - max} more chars)` : str
  } catch {
    return '[unserializable]'
  }
}

// API call helpers
export const supabaseApi = {
  // Projects
  async createProject(projectData: Partial<VideoProject>) {
    const { data, error } = await supabase
      .from('video_projects')
      .insert(projectData)
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  async updateProject(id: string, updates: Partial<VideoProject>) {
    const { data, error } = await supabase
      .from('video_projects')
      .update(updates)
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  async getProject(id: string) {
    const { data, error } = await supabase
      .from('video_projects')
      .select('*')
      .eq('id', id)
      .single()
    
    if (error) throw error
    return data
  },

  async getPublishedProjects() {
    const { data, error } = await supabase
      .from('video_projects')
      .select(`
        *,
        playbooks!inner(
          playbook_yaml,
          tools_used,
          is_published
        )
      `)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
    
    if (error) throw error
    return data
  },

  // Plan templates
  async getPlanTemplates() {
    const { data, error } = await supabase
      .from('plan_templates')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data as PlanTemplate[];
  },

  // Storyboard frames
  async getProjectFrames(projectId: string) {
    const { data, error } = await supabase
      .from('storyboard_frames')
      .select('*')
      .eq('project_id', projectId)
      .order('frame_number')
    
    if (error) throw error
    return data
  },

  async updateFrame(id: string, updates: Partial<StoryboardFrame>) {
    const { data, error } = await supabase
      .from('storyboard_frames')
      .update(updates)
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data
  },

  // Video clips
  async getFrameClips(frameId: string) {
    const { data, error } = await supabase
      .from('video_clips')
      .select('*')
      .eq('frame_id', frameId)
      .order('created_at')
    
    if (error) throw error
    return data
  },

  // Edge function calls
  async callEdgeFunction(functionName: string, body: any, options?: { timeoutMs?: number }) {
    const safeBody = toSafeJson(body)
    // Try to use the user's JWT if available, otherwise fall back to anon key
    let authToken: string | undefined
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      authToken = sessionData.session?.access_token
    } catch {
      // ignore
    }

    const authHeader = `Bearer ${authToken || (import.meta.env.VITE_SUPABASE_ANON_KEY || '')}`

    let timeoutId: ReturnType<typeof setTimeout> | undefined

    console.log('[supabaseApi.callEdgeFunction] invoke', functionName, {
      hasUserToken: !!authToken,
      payloadPreview: preview(safeBody),
      timeoutMs: options?.timeoutMs ?? null
    })

    try {
      const invokePromise = supabase.functions.invoke(functionName, {
        body: safeBody,
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader
        }
      })

      let data: any, error: any
      if (options?.timeoutMs) {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Request timed out')), options.timeoutMs)
        })
        ;({ data, error } = await Promise.race([invokePromise, timeoutPromise]) as any)
      } else {
        ;({ data, error } = await invokePromise)
      }

      if (timeoutId) clearTimeout(timeoutId)

      if (error) {
        console.error('[supabaseApi.callEdgeFunction] error', {
          functionName,
          message: error.message,
          name: (error as any).name,
          context: (error as any).context || null
        })
        throw error
      }

      console.log('[supabaseApi.callEdgeFunction] success', functionName)
      return data
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId)
      if ((err as any)?.name === 'AbortError') {
        console.error('[supabaseApi.callEdgeFunction] timeout', functionName)
        throw new Error('Request timed out')
      }
      console.error('[supabaseApi.callEdgeFunction] exception', err)
      throw err
    }
  }
}