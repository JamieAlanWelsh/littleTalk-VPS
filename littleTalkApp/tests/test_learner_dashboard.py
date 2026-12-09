from datetime import timedelta

from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from littleTalkApp.models import ExerciseSession, Learner, Role
from littleTalkApp.tests.base import BaseFlowTestMixin
from littleTalkApp.views_modules.dashboard import _build_dashboard_exercise_groups


class BuildDashboardExerciseGroupsTests(TestCase):
    def test_exercises_without_sessions_are_omitted(self):
        # "categorisation" (Key Stage 1) has sessions; everything else is 0.
        groups = _build_dashboard_exercise_groups({"categorisation": 3, "all": 3})

        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]["label"], "Key Stage 1")
        self.assertEqual([e["id"] for e in groups[0]["exercises"]], ["categorisation"])
        self.assertEqual(groups[0]["exercises"][0]["count"], 3)

    def test_stage_is_hidden_when_no_exercises_have_sessions(self):
        groups = _build_dashboard_exercise_groups({})

        self.assertEqual(groups, [])

    def test_only_stages_with_sessions_are_shown(self):
        # "categorisation" is Key Stage 1, "spot-on" is Early Years.
        groups = _build_dashboard_exercise_groups({"categorisation": 1, "spot-on": 2})

        labels = [group["label"] for group in groups]
        self.assertEqual(labels, ["Early Years", "Key Stage 1"])


class LearnerDashboardExerciseFilterTests(BaseFlowTestMixin, TestCase):
    def _create_session(self, learner, exercise_id):
        now = timezone.now()
        ExerciseSession.objects.create(
            learner=learner,
            exercise_id=exercise_id,
            difficulty_selected="2",
            difficulty_label="Medium",
            started_at=now - timedelta(minutes=5),
            completed_at=now,
            total_questions=10,
            incorrect_answers=0,
            attempts_per_question=[1] * 10,
        )

    def test_only_stages_with_sessions_render_in_dashboard(self):
        user, profile, school = self.create_staff_user_with_school(
            username="dashboard_staff", role=Role.ADMIN
        )
        learner = Learner.objects.create(user=user, school=school, name="Pupil", exp=10)
        self._create_session(learner, "categorisation")

        self.client.force_login(user)
        self.set_selected_school(school.id)
        response = self.client.get(
            reverse("learner_dashboard"), {"learner": learner.learner_uuid}
        )

        self.assertEqual(response.status_code, 200)
        exercise_groups = response.context["exercise_groups"]
        self.assertEqual([g["label"] for g in exercise_groups], ["Key Stage 1"])
        self.assertContains(response, "Key Stage 1")
        self.assertNotContains(response, "Key Stage 2")
        self.assertNotContains(response, "Early Years")

    def test_empty_state_shown_when_pupil_has_no_sessions(self):
        user, profile, school = self.create_staff_user_with_school(
            username="dashboard_staff_empty", role=Role.ADMIN
        )
        learner = Learner.objects.create(user=user, school=school, name="New Pupil", exp=0)

        self.client.force_login(user)
        self.set_selected_school(school.id)
        response = self.client.get(
            reverse("learner_dashboard"), {"learner": learner.learner_uuid}
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["exercise_groups"], [])
        self.assertContains(response, "No exercises completed yet.")
        self.assertNotContains(response, "progress-chart")
        self.assertNotContains(response, "Statistics")
