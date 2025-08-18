-- Table for storing reusable plan templates
CREATE TABLE plan_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
    template_name TEXT NOT NULL,
    plan_data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT unique_user_template_name UNIQUE(user_id, template_name)
);

-- Enable RLS
ALTER TABLE plan_templates ENABLE ROW LEVEL SECURITY;

-- Policies for plan_templates
CREATE POLICY "Users can view their own templates"
ON plan_templates FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own templates"
ON plan_templates FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own templates"
ON plan_templates FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own templates"
ON plan_templates FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Add comments for clarity
COMMENT ON TABLE plan_templates IS 'Stores reusable video project plan templates created by users.';
COMMENT ON COLUMN plan_templates.plan_data IS 'JSON object containing all data needed to reconstruct a plan, e.g., creative brief, prompts, model settings.';
