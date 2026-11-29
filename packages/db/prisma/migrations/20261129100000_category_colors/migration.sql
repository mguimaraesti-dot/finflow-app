-- Categorias padrão ganham a cor que a tela já mostrava, para subcategorias poderem herdar a cor da mãe.
UPDATE categories SET color = CASE icon
  WHEN 'utensils' THEN '#e8590c'
  WHEN 'shopping-cart' THEN '#2f9e44'
  WHEN 'house' THEN '#1c7ed6'
  WHEN 'car' THEN '#7048e8'
  WHEN 'heart-pulse' THEN '#e03131'
  WHEN 'graduation-cap' THEN '#3b5bdb'
  WHEN 'party-popper' THEN '#d6336c'
  WHEN 'repeat' THEN '#0c8599'
  WHEN 'shopping-bag' THEN '#ae3ec9'
  WHEN 'circle-ellipsis' THEN '#868e96'
  WHEN 'wallet' THEN '#2f9e44'
  WHEN 'briefcase' THEN '#7048e8'
  WHEN 'trending-up' THEN '#0c8599'
END
WHERE color IS NULL AND icon IN ('utensils','shopping-cart','house','car','heart-pulse','graduation-cap','party-popper','repeat','shopping-bag','circle-ellipsis','wallet','briefcase','trending-up');

-- Subcategorias sem cor herdam a da mãe.
UPDATE categories c SET color = p.color
FROM categories p
WHERE c.parent_id = p.id AND c.workspace_id = p.workspace_id AND c.color IS NULL AND p.color IS NOT NULL;
