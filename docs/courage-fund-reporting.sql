-- Courage Fund reporting queries.
-- Read-only. Run only against verified contribution records.
-- Do not enroll contributors in marketing audiences from these results.

-- Contribution totals, counts, refunds, and net contributions.
-- Combined partial refunds stay in manual review and are not included in refunded_amount_cents.
select
  count(*) as contribution_count,
  coalesce(sum(amount_cents), 0) as contribution_total_cents,
  coalesce(sum(refunded_amount_cents), 0) as refund_total_cents,
  coalesce(sum(amount_cents - refunded_amount_cents), 0) as net_contribution_cents
from public.courage_fund_contributions;

-- Standalone versus combined contributions.
select
  purpose,
  count(*) as contribution_count,
  coalesce(sum(amount_cents), 0) as contribution_total_cents,
  coalesce(sum(refunded_amount_cents), 0) as refund_total_cents,
  coalesce(sum(amount_cents - refunded_amount_cents), 0) as net_contribution_cents
from public.courage_fund_contributions
group by purpose
order by purpose;

-- Stripe reconciliation references. Do not export customer emails unless required for owner reconciliation.
select
  stripe_checkout_session_id,
  stripe_payment_intent_id,
  purpose,
  product_key,
  amount_cents,
  refunded_amount_cents,
  status,
  created_at
from public.courage_fund_contributions
order by created_at desc;

-- Distinguish merchandise-only purchasers, standalone supporters, and combined customers.
-- Merchandise-only purchasers have a bookstore order and no matching contribution session.
select
  o.stripe_checkout_session_id,
  o.product_key,
  o.amount_cents as merchandise_cents,
  c.amount_cents as contribution_cents,
  case
    when c.stripe_checkout_session_id is null then 'merchandise_purchaser'
    else 'merchandise_and_contribution'
  end as customer_class
from public.bookstore_orders o
left join public.courage_fund_contributions c
  on c.stripe_checkout_session_id = o.stripe_checkout_session_id
order by o.created_at desc;

select
  stripe_checkout_session_id,
  amount_cents as contribution_cents,
  status
from public.courage_fund_contributions
where purpose = 'courage_fund_standalone'
order by created_at desc;

-- Courage Supporters are verified certificate purchasers. Historical rows stay unclassified.
-- These queries do not enroll anyone in marketing audiences.
select
  customer_class,
  supporter_product,
  purpose,
  count(*) as purchase_count,
  coalesce(sum(amount_cents), 0) as amount_cents
from public.courage_fund_contributions
group by customer_class, supporter_product, purpose
order by customer_class, purpose;

select
  c.stripe_checkout_session_id,
  c.recipient_name,
  c.customer_class,
  s.certificate_reference,
  s.delivery_status,
  s.issued_at,
  s.revoked_at
from public.courage_fund_contributions c
left join public.courage_supporter_certificates s
  on s.stripe_checkout_session_id = c.stripe_checkout_session_id
where c.customer_class = 'courage_supporter'
order by c.created_at desc;
