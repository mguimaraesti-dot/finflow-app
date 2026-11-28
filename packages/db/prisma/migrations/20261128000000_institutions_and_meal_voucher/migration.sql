-- VR/VA como tipo de conta.
ALTER TYPE "account_type" ADD VALUE IF NOT EXISTS 'meal_voucher' BEFORE 'other';

ALTER TABLE "institutions" ADD COLUMN "color" TEXT;
ALTER TABLE "institutions" ADD CONSTRAINT institutions_color_hex CHECK (color IS NULL OR color ~ '^#[0-9a-f]{6}$');

-- Catálogo de instituições (código COMPE quando existe). Só nome e cor: logotipos são marcas de
-- terceiros e não ficam no FinFlow.
INSERT INTO "institutions" (name, code, color) VALUES
  ('Nubank', '260', '#820ad1'),
  ('Itaú', '341', '#ec7000'),
  ('Banco do Brasil', '001', '#fae128'),
  ('Caixa', '104', '#005ca9'),
  ('Bradesco', '237', '#cc092f'),
  ('Santander', '033', '#ec0000'),
  ('Banco Inter', '077', '#ff7a00'),
  ('C6 Bank', '336', '#242424'),
  ('Mercado Pago', '323', '#00b1ea'),
  ('PicPay', '380', '#21c25e'),
  ('PagBank', '290', '#1bb99a'),
  ('Banco Original', '212', '#00a859'),
  ('BTG Pactual', '208', '#0b2856'),
  ('XP Investimentos', '102', '#1d1d1b'),
  ('Sicoob', '756', '#003641'),
  ('Sicredi', '748', '#3fa110'),
  ('Banrisul', '041', '#004b8d'),
  ('Safra', '422', '#1c3664'),
  ('Banco Pan', '623', '#0d3b66'),
  ('Neon', '536', '#00a5e5'),
  ('Next', '237-N', '#00ff5f'),
  ('Will Bank', '280', '#ffd500'),
  ('Cora', '403', '#fe3e6d'),
  ('Stone', '197', '#00a868'),
  ('BRB', '070', '#0e3a7a'),
  ('Banco do Nordeste', '004', '#a6192e'),
  ('Banestes', '021', '#004a8f'),
  ('Digio', '335', '#003c7e'),
  ('Banco BV', '655', '#1a4eaf'),
  ('Modal Mais', '746', '#e30613')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, color = EXCLUDED.color;
