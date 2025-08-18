import React, { useState, useEffect, useMemo } from 'react';
import { supabaseApi, PlanTemplate } from '../lib/supabase';
import { useVideoAgent } from '../contexts/VideoAgentContext';
import { Search, Filter, Grid, List, Star, Clock, Tag, Copy, Trash2, Edit, X, Play } from 'lucide-react';

interface TemplateFilters {
  search: string;
  tags: string[];
  sortBy: 'created_at' | 'template_name' | 'usage_count';
  sortOrder: 'asc' | 'desc';
  viewMode: 'grid' | 'list';
}

const TemplateBrowser = () => {
  const [templates, setTemplates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState<TemplateFilters>({
    search: '',
    tags: [],
    sortBy: 'created_at',
    sortOrder: 'desc',
    viewMode: 'grid'
  });
  const [selectedTemplate, setSelectedTemplate] = useState<any | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const { loadProjectFromTemplate } = useVideoAgent();

  useEffect(() => {
    const fetchTemplates = async () => {
      try {
        setIsLoading(true);
        const fetchedTemplates = await supabaseApi.getPlanTemplates();

        const enhancedTemplates = fetchedTemplates.map((template: PlanTemplate) => ({
          ...template,
          tags: extractTags(template.plan_data),
          usageCount: template.plan_data.usage_count || 0,
          rating: template.plan_data.rating || 0,
          thumbnail: generateThumbnail(template.plan_data)
        }));

        setTemplates(enhancedTemplates);
      } catch (error) {
        console.error("Error fetching templates:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTemplates();
  }, []);

  const extractTags = (planData: any): string[] => {
    const tags = [];
    if (planData.creative_brief) {
      const keywords = planData.creative_brief.toLowerCase().match(/\b\w+\b/g) || [];
      const commonTags = ['cinematic', 'tutorial', 'promotional', 'educational', 'documentary'];
      tags.push(...keywords.filter(k => commonTags.includes(k)));
    }
    if (planData.style) tags.push(planData.style);
    if (planData.duration) {
      if (planData.duration < 30) tags.push('short');
      else if (planData.duration < 120) tags.push('medium');
      else tags.push('long');
    }
    return [...new Set(tags)];
  };

  const generateThumbnail = (planData: any): string => {
    if (planData.storyboard_frames?.[0]?.image_url) {
      return planData.storyboard_frames[0].image_url;
    }
    const gradients = ['from-purple-500 to-pink-500', 'from-blue-500 to-green-500', 'from-orange-500 to-red-500'];
    return gradients[Math.floor(Math.random() * gradients.length)];
  };

  const filteredAndSortedTemplates = useMemo(() => {
    let filtered = templates.filter(t => {
      if (filters.search && !t.template_name.toLowerCase().includes(filters.search.toLowerCase())) return false;
      if (filters.tags.length > 0 && !filters.tags.some((tag: string) => t.tags?.includes(tag))) return false;
      return true;
    });

    filtered.sort((a, b) => {
      let comparison = 0;
      switch (filters.sortBy) {
        case 'template_name':
          comparison = a.template_name.localeCompare(b.template_name);
          break;
        case 'usage_count':
          comparison = (a.usageCount || 0) - (b.usageCount || 0);
          break;
        default:
          comparison = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return filters.sortOrder === 'asc' ? comparison : -comparison;
    });

    return filtered;
  }, [templates, filters]);

  const TemplatePreview = ({ template }: { template: any }) => (
    <div className="glass-frame-editor-overlay">
      <div className="glass-frame-editor-modal max-w-4xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="glass-text-primary text-xl font-semibold">{template.template_name}</h3>
          <button onClick={() => setShowPreview(false)} className="glass-button p-2"><X size={20} /></button>
        </div>
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="glass-subtle p-4 rounded-lg"><h4 className="glass-text-primary font-medium mb-2">Details</h4><div className="space-y-2 text-sm"><div className="flex justify-between"><span className="glass-text-secondary">Created:</span><span className="glass-text-primary">{new Date(template.created_at).toLocaleDateString()}</span></div><div className="flex justify-between"><span className="glass-text-secondary">Usage:</span><span className="glass-text-primary">{template.usageCount || 0} times</span></div><div className="flex justify-between"><span className="glass-text-secondary">Rating:</span><div className="flex">{[...Array(5)].map((_, i) => (<Star key={i} size={14} className={i < (template.rating || 0) ? 'text-yellow-500 fill-current' : 'text-gray-500'}/>))}</div></div></div></div>
          <div className="glass-subtle p-4 rounded-lg"><h4 className="glass-text-primary font-medium mb-2">Tags</h4><div className="flex flex-wrap gap-2">{template.tags?.map((tag: string) => (<span key={tag} className="glass-status-badge draft text-xs">{tag}</span>))}</div></div>
        </div>
        <div className="glass-subtle p-4 rounded-lg mb-4"><h4 className="glass-text-primary font-medium mb-2">Creative Brief</h4><p className="glass-text-secondary text-sm whitespace-pre-wrap">{template.plan_data.creative_brief || 'No brief available'}</p></div>
        {template.plan_data.storyboard_frames && <div className="glass-subtle p-4 rounded-lg mb-4"><h4 className="glass-text-primary font-medium mb-2">Storyboard ({template.plan_data.storyboard_frames.length} frames)</h4><div className="grid grid-cols-4 gap-2">{template.plan_data.storyboard_frames.slice(0, 8).map((frame: any, index: number) => (<div key={index} className="glass-image-frame p-2"><div className="aspect-video bg-gradient-to-br from-purple-500/20 to-pink-500/20 rounded" /><p className="glass-text-secondary text-xs mt-1 truncate">Frame {index + 1}</p></div>))}</div></div>}
        <div className="flex justify-end gap-2">
          <button onClick={() => setShowPreview(false)} className="glass-button">Close</button>
          <button onClick={() => { loadProjectFromTemplate(template.id); setShowPreview(false); }} className="glass-approve-button">Use This Template</button>
        </div>
      </div>
    </div>
  );

  if (isLoading) {
    return <div className="glass p-8 rounded-lg"><div className="flex items-center justify-center"><div className="glass-loading-spinner" /><span className="glass-text-secondary ml-3">Loading templates...</span></div></div>;
  }

  return (
    <div className="template-browser-container glass p-4 rounded-lg h-full flex flex-col">
      <h3 className="glass-text-primary text-xl font-semibold mb-4">Project Templates</h3>
      <div className="controls mb-4 space-y-3">
        <div className="relative"><Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} /><input type="text" placeholder="Search templates..." value={filters.search} onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))} className="glass-input pl-10 w-full"/></div>
        <div className="flex gap-2"><select value={filters.sortBy} onChange={e => setFilters(prev => ({ ...prev, sortBy: e.target.value as any }))} className="glass-select flex-1"><option value="created_at">Sort by Date</option><option value="template_name">Sort by Name</option><option value="usage_count">Sort by Usage</option></select><button onClick={() => setFilters(prev => ({ ...prev, sortOrder: prev.sortOrder === 'asc' ? 'desc' : 'asc' }))} className="glass-button px-3">{filters.sortOrder === 'asc' ? '↑' : '↓'}</button><button onClick={() => setFilters(prev => ({ ...prev, viewMode: prev.viewMode === 'grid' ? 'list' : 'grid' }))} className="glass-button px-3">{filters.viewMode === 'grid' ? <List size={18} /> : <Grid size={18} />}</button></div>
      </div>
      <div className="flex-1 overflow-y-auto glass-scrollbar">
        {filteredAndSortedTemplates.length === 0 ? <div className="text-center py-12"><p className="glass-text-secondary">No matching templates found.</p></div> : filters.viewMode === 'grid' ? (
          <div className="grid grid-cols-2 gap-3">{filteredAndSortedTemplates.map(template => (<div key={template.id} className="template-card glass-explore-card p-3"><div className={`aspect-video bg-gradient-to-br ${typeof template.thumbnail === 'string' && template.thumbnail.startsWith('from-') ? template.thumbnail : 'from-gray-500 to-gray-600'} rounded-lg mb-2 cursor-pointer`} onClick={() => { setSelectedTemplate(template); setShowPreview(true); }} /><h4 className="glass-text-primary font-medium text-sm mb-1 truncate">{template.template_name}</h4><div className="flex items-center justify-between text-xs"><span className="glass-text-secondary flex items-center gap-1"><Clock size={10} />{new Date(template.created_at).toLocaleDateString()}</span><div className="flex gap-1"><button onClick={() => loadProjectFromTemplate(template.id)} className="glass-button p-1" title="Use template"><Copy size={12} /></button></div></div></div>))}</div>
        ) : (
          <div className="space-y-2">{filteredAndSortedTemplates.map(template => (<div key={template.id} className="template-card glass-subtle p-3 rounded-lg"><div className="flex items-center justify-between"><div className="flex-1"><h4 className="glass-text-primary font-medium">{template.template_name}</h4><p className="glass-text-secondary text-sm">Created {new Date(template.created_at).toLocaleDateString()}</p></div><div className="flex gap-2"><button onClick={() => { setSelectedTemplate(template); setShowPreview(true); }} className="glass-button">Preview</button><button onClick={() => loadProjectFromTemplate(template.id)} className="glass-approve-button">Use</button></div></div></div>))}</div>
        )}
      </div>
      {showPreview && selectedTemplate && <TemplatePreview template={selectedTemplate} />}
    </div>
  );
};

export default TemplateBrowser;
