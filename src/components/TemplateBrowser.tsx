import React, { useState, useEffect } from 'react';
import { supabaseApi, PlanTemplate } from '../lib/supabase';
import { useVideoAgent } from '../contexts/VideoAgentContext';

import { useMemo } from 'react';

const TemplateBrowser = () => {
  const [templates, setTemplates] = useState<PlanTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'created_at' | 'template_name'>('created_at');
  const { loadProjectFromTemplate } = useVideoAgent(); // This function will be added to the context

  const filteredAndSortedTemplates = useMemo(() => {
    return templates
      .filter(t => t.template_name.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => {
        if (sortBy === 'template_name') {
          return a.template_name.localeCompare(b.template_name);
        }
        // Default to sorting by date (newest first)
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [templates, searchTerm, sortBy]);

  useEffect(() => {
    const fetchTemplates = async () => {
      try {
        setIsLoading(true);
        // This function needs to be added to supabase.ts
        const fetchedTemplates = await supabaseApi.getPlanTemplates();
        setTemplates(fetchedTemplates);
      } catch (error) {
        console.error("Error fetching templates:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTemplates();
  }, []);

  if (isLoading) {
    return <div>Loading templates...</div>;
  }

  return (
    <div className="template-browser-container glass-pane">
      <h3>Load from Template</h3>
      <div className="controls">
        <input
          type="text"
          placeholder="Search templates..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="glass-input"
        />
        <select value={sortBy} onChange={e => setSortBy(e.target.value as any)} className="glass-select">
          <option value="created_at">Sort by Date</option>
          <option value="template_name">Sort by Name</option>
        </select>
      </div>
      <div className="template-list">
        {filteredAndSortedTemplates.length === 0 ? (
          <p>No matching templates found.</p>
        ) : (
          filteredAndSortedTemplates.map(template => (
            <div key={template.id} className="template-card">
              <h4>{template.template_name}</h4>
              <p>Created: {new Date(template.created_at).toLocaleDateString()}</p>
              <button onClick={() => loadProjectFromTemplate(template.id)} className="glass-button">
                Load
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default TemplateBrowser;
