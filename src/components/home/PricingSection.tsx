
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, School } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { studentPremiumPricing } from '@/data/pricing';

const PricingSection = () => {
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'annual'>('monthly');

  const features = {
    free: [
      'UHPAB guideline summaries',
      'Basic outlining templates',
      'UHPAB structure enforcement checks',
      'Plagiarism awareness information',
      'Ethical guidelines',
      'Basic progress tracking',
      'Basic formatting guidance',
    ],
    premium: [
      'Guided section writing support',
      'Clear academic paragraph improvement',
      'Guided academic writing assistance',
      'Integrated APA 7th citation generation',
      'Detailed formatting checks',
      'Premium templates and examples',
      'Advanced feedback on content',
      'Smart suggestions for each section',
    ],
  };

  return (
    <section id="plans" className="scroll-mt-16 border-t py-8 sm:py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="mb-6 text-center text-3xl font-semibold">Plans and pricing</h2>
        <Tabs defaultValue="individual" className="w-full">
          <TabsList aria-label="Account type" className="mx-auto mb-5 grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="individual">Individual</TabsTrigger>
            <TabsTrigger value="institution">Schools</TabsTrigger>
          </TabsList>
          
          <TabsContent value="individual" className="space-y-8">
            <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-2">
              {/* Free Plan */}
              <div className="public-plan">
                <div className="flex flex-col h-full">
                  <h3 className="text-2xl font-bold mb-2">Free</h3>
                  <p className="text-2xl font-bold mb-6">UGX 0/mo</p>
                  <div className="mb-6 flex-grow space-y-3 text-sm leading-6">
                    {features.free.map((feature, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                  <Button asChild className="w-full">
                    <Link to="/register">Get Started</Link>
                  </Button>
                </div>
              </div>

              {/* Premium Plan */}
              <div className="public-plan">
                <div className="flex flex-col h-full">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
                    <h3 className="text-2xl font-bold">Premium</h3>
                    <div className="flex items-center gap-2">
                      <Switch id="billing-switch" aria-label="Annual billing" checked={billingPeriod === 'annual'}
                        onCheckedChange={checked => setBillingPeriod(checked ? 'annual' : 'monthly')} />
                      <Label htmlFor="billing-switch" className="inline-flex min-h-11 cursor-pointer items-center text-sm">
                        Annual billing (10% off)
                      </Label>
                    </div>
                  </div>
                  <p aria-live="polite" className="text-2xl font-bold mb-1">
                    {studentPremiumPricing[billingPeriod].compact}
                  </p>
                  <p className="mb-4 border-l-2 border-warning pl-3 text-sm leading-6">
                    <strong>Premium activation is currently unavailable.</strong> Prices are for reference only. You can continue with Free.
                  </p>
                  <p className="text-sm text-muted-foreground mb-6">Everything in Free, plus:</p>
                  <div className="mb-6 flex-grow space-y-3 text-sm leading-6">
                    {features.premium.map((feature, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                  <Button asChild variant="outline" className="w-full">
                    <Link to={`/premium?billing=${billingPeriod}`}>View plan in workspace</Link>
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>
          
          <TabsContent value="institution" className="space-y-8">
            <div className="public-plan mx-auto max-w-3xl">
              <School className="h-6 w-6 text-primary" />
              <h3 className="mt-4 text-xl font-semibold">School collaboration</h3>
              <p className="mt-3 leading-7 text-muted-foreground">Shared candidate records, assignments and supervisor reviews are not available yet. Students can use their individual research workspaces and share downloaded work through their school.</p>
              <Button asChild variant="outline" className="mt-5"><Link to="/school-signup">View availability</Link></Button>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
};

export default PricingSection;
