
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { GlassmorphismCard } from '@/components/ui/glassmorphism-card';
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
    <section id="plans" className="scroll-mt-16 border-t py-12">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className="mb-6 text-center text-3xl font-semibold">Plans and pricing</h2>
        <div className="flex justify-center mb-8">
          <div className="bg-muted/50 p-1 rounded-md flex items-center">
            <div className="flex items-center gap-2 px-3">
              <Switch 
                id="billing-switch"
                aria-label="Annual billing"
                checked={billingPeriod === 'annual'}
                onCheckedChange={(checked) => setBillingPeriod(checked ? 'annual' : 'monthly')}
              />
              <Label htmlFor="billing-switch" className="text-sm">
                {billingPeriod === 'monthly' ? 'Monthly billing' : 'Annual billing (10% off)'}
              </Label>
            </div>
          </div>
        </div>
        
        <Tabs defaultValue="individual" className="w-full">
          <TabsList className="grid grid-cols-2 w-full max-w-md mx-auto mb-8">
            <TabsTrigger value="individual">Individual</TabsTrigger>
            <TabsTrigger value="institution">Schools</TabsTrigger>
          </TabsList>
          
          <TabsContent value="individual" className="space-y-8">
            <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
              {/* Free Plan */}
              <GlassmorphismCard 
                className="study-card p-6 animate-fade-up"
                glow
              >
                <div className="flex flex-col h-full">
                  <h3 className="text-2xl font-bold mb-2">Free</h3>
                  <p className="text-2xl font-bold mb-6">UGX 0/mo</p>
                  <div className="space-y-4 mb-8 flex-grow">
                    {features.free.map((feature, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <Check className="text-primary shrink-0" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                  <Button asChild className="w-full" variant="outline">
                    <Link to="/register">Get Started</Link>
                  </Button>
                </div>
              </GlassmorphismCard>

              {/* Premium Plan */}
              <GlassmorphismCard 
                className="study-card p-6 relative overflow-hidden animate-fade-up [animation-delay:120ms]"
                glow
              >

                <div className="flex flex-col h-full">
                  <h3 className="text-2xl font-bold mb-2">Premium</h3>
                  <p aria-live="polite" className="text-2xl font-bold mb-1">
                    {studentPremiumPricing[billingPeriod].compact}
                  </p>
                  <p className="mb-4 border-l-2 border-warning pl-3 text-sm leading-6">
                    <strong>Premium activation is currently unavailable.</strong> Prices are for reference only. You can continue with Free.
                  </p>
                  <p className="text-sm text-muted-foreground mb-6">Everything in Free, plus:</p>
                  <div className="space-y-4 mb-8 flex-grow">
                    {features.premium.map((feature, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <Check className="text-primary shrink-0" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                  <Button asChild variant="outline" className="w-full">
                    <Link to={`/premium?billing=${billingPeriod}`}>View plan in workspace</Link>
                  </Button>
                </div>
              </GlassmorphismCard>
            </div>
          </TabsContent>
          
          <TabsContent value="institution" className="space-y-8">
            <GlassmorphismCard className="study-card mx-auto max-w-3xl p-8">
              <School className="h-6 w-6 text-primary" />
              <h3 className="mt-4 text-xl font-semibold">School collaboration</h3>
              <p className="mt-3 leading-7 text-muted-foreground">Shared candidate records, assignments and supervisor reviews are not available yet. Students can use their individual research workspaces and share downloaded work through their school.</p>
              <Button asChild variant="outline" className="mt-5"><Link to="/school-signup">View availability</Link></Button>
            </GlassmorphismCard>
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
};

export default PricingSection;
